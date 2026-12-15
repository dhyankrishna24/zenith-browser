#include "browser_controller.hpp"

#include <algorithm>
#include <atomic>
#include <cstdlib>
#include <fstream>
#include <functional>
#include <sstream>

#if defined(_WIN32)
#include <windows.h>
#include <psapi.h>
#include <shellapi.h>
#else
#include <sys/types.h>
#include <unistd.h>
#endif

#include "include/base/cef_callback.h"
#include "include/cef_app.h"
#include "include/cef_download_handler.h"
#include "include/wrapper/cef_closure_task.h"
#include "include/wrapper/cef_helpers.h"

namespace zenith {

namespace {

std::atomic<uint64_t> g_id_counter{1};

std::string NextId(const std::string& prefix) {
  return prefix + "-" + std::to_string(g_id_counter.fetch_add(1));
}

std::string EscapeForJsString(const std::string& input) {
  std::string out;
  out.reserve(input.size() + 16);
  for (char c : input) {
    switch (c) {
      case '\\': out += "\\\\"; break;
      case '\'': out += "\\'"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      default: out += c; break;
    }
  }
  return out;
}

std::string MapResourceType(CefRequest::ResourceType rt) {
  switch (rt) {
    case RT_MAIN_FRAME: return "document";
    case RT_SUB_FRAME: return "subdocument";
    case RT_STYLESHEET: return "stylesheet";
    case RT_SCRIPT: return "script";
    case RT_IMAGE: return "image";
    case RT_FONT_RESOURCE: return "font";
    case RT_OBJECT: return "object";
    case RT_XHR: return "xhr";
    case RT_PING: return "ping";
    case RT_MEDIA: return "media";
    default: return "other";
  }
}

class ThumbnailObserver : public CefDevToolsMessageObserver {
 public:
  ThumbnailObserver(BrowserController* controller, std::string tab_id)
      : controller_(controller), tab_id_(std::move(tab_id)) {}

  void OnDevToolsMethodResult(CefRefPtr<CefBrowser> /*browser*/,
                              int /*message_id*/,
                              bool success,
                              const void* result,
                              size_t result_size) override {
    if (!success || !result || result_size == 0) return;
    try {
      const std::string json_str(static_cast<const char*>(result), result_size);
      const auto parsed = nlohmann::json::parse(json_str);
      if (parsed.contains("data") && parsed["data"].is_string()) {
        const std::string data_url = "data:image/jpeg;base64," + parsed["data"].get<std::string>();
        controller_->OnScreenshotCaptured(tab_id_, data_url);
      }
    } catch (...) {
      // Ignore malformed screenshot payload
    }
  }

 private:
  BrowserController* controller_;
  std::string tab_id_;
  IMPLEMENT_REFCOUNTING(ThumbnailObserver);
};

class TabResourceHandler : public CefResourceRequestHandler {
 public:
  explicit TabResourceHandler(BrowserController* controller) : controller_(controller) {}

  ReturnValue OnBeforeResourceLoad(CefRefPtr<CefBrowser> /*browser*/,
                                   CefRefPtr<CefFrame> frame,
                                   CefRefPtr<CefRequest> request,
                                   CefRefPtr<CefCallback> /*callback*/) override {
    if (!controller_ || !controller_->Adblock()) return RV_CONTINUE;
    const std::string url = request->GetURL().ToString();
    std::string source = request->GetReferrerURL().ToString();
    if (source.empty() && frame) {
      source = frame->GetURL().ToString();
    }
    const std::string rtype = MapResourceType(request->GetResourceType());
    if (controller_->Adblock()->ShouldBlock(url, source, rtype)) {
      return RV_CANCEL;
    }
    return RV_CONTINUE;
  }

 private:
  BrowserController* controller_;
  IMPLEMENT_REFCOUNTING(TabResourceHandler);
};

class ZenithClientBase : public CefClient,
                         public CefLifeSpanHandler,
                         public CefLoadHandler,
                         public CefDisplayHandler,
                         public CefRequestHandler,
                         public CefDownloadHandler,
                         public CefFindHandler,
                         public CefDragHandler {
 public:
  ZenithClientBase(BrowserController* controller, std::string tab_id, bool is_shell, bool is_peek = false)
      : controller_(controller),
        tab_id_(std::move(tab_id)),
        is_shell_(is_shell),
        is_peek_(is_peek) {}

  CefRefPtr<CefLifeSpanHandler> GetLifeSpanHandler() override { return this; }
  CefRefPtr<CefLoadHandler> GetLoadHandler() override { return this; }
  CefRefPtr<CefDisplayHandler> GetDisplayHandler() override { return this; }
  CefRefPtr<CefRequestHandler> GetRequestHandler() override { return this; }
  CefRefPtr<CefDownloadHandler> GetDownloadHandler() override { return this; }
  CefRefPtr<CefFindHandler> GetFindHandler() override { return this; }
  CefRefPtr<CefDragHandler> GetDragHandler() override { return this; }

  void OnAfterCreated(CefRefPtr<CefBrowser> browser) override {
    CEF_REQUIRE_UI_THREAD();
    if (is_shell_) {
      controller_->OnShellBrowserCreated(browser);
    } else if (!is_peek_) {
      controller_->OnTabBrowserCreated(tab_id_, browser);
    }
  }

  void OnBeforeClose(CefRefPtr<CefBrowser> browser) override {
    CEF_REQUIRE_UI_THREAD();
    if (auto router = controller_->MessageRouter()) {
      router->OnBeforeClose(browser);
    }
  }

  bool OnBeforePopup(CefRefPtr<CefBrowser> /*browser*/,
                     CefRefPtr<CefFrame> /*frame*/,
                     int /*popup_id*/,
                     const CefString& target_url,
                     const CefString& /*target_frame_name*/,
                     CefLifeSpanHandler::WindowOpenDisposition /*target_disposition*/,
                     bool /*user_gesture*/,
                     const CefPopupFeatures& /*popupFeatures*/,
                     CefWindowInfo& /*windowInfo*/,
                     CefRefPtr<CefClient>& /*client*/,
                     CefBrowserSettings& /*settings*/,
                     CefRefPtr<CefDictionaryValue>& /*extra_info*/,
                     bool* /*no_javascript_access*/) override {
    controller_->OnPopupRequested(target_url.ToString());
    return true;
  }

  void OnTitleChange(CefRefPtr<CefBrowser> /*browser*/, const CefString& title) override {
    if (!is_shell_ && !is_peek_) controller_->OnTabTitleChange(tab_id_, title.ToString());
  }

  void OnAddressChange(CefRefPtr<CefBrowser> /*browser*/,
                       CefRefPtr<CefFrame> frame,
                       const CefString& url) override {
    if (!is_shell_ && !is_peek_ && frame && frame->IsMain()) {
      controller_->OnTabAddressChange(tab_id_, url.ToString());
    }
  }

  void OnFaviconURLChange(CefRefPtr<CefBrowser> /*browser*/,
                          const std::vector<CefString>& icon_urls) override {
    if (!is_shell_ && !is_peek_ && !icon_urls.empty()) {
      controller_->OnTabFaviconChange(tab_id_, icon_urls.front().ToString());
    }
  }

  bool OnConsoleMessage(CefRefPtr<CefBrowser> /*browser*/,
                        cef_log_severity_t /*level*/,
                        const CefString& message,
                        const CefString& /*source*/,
                        int /*line*/) override {
    const std::string msg = message.ToString();
    const std::string prefix = "__ZENITH_ZAP__:";
    if (msg.rfind(prefix, 0) == 0) {
      controller_->OnCustomZapRule(msg.substr(prefix.size()));
      return true;
    }
    return false;
  }

  void OnLoadingStateChange(CefRefPtr<CefBrowser> /*browser*/,
                            bool isLoading,
                            bool canGoBack,
                            bool canGoForward) override {
    if (!is_shell_ && !is_peek_) {
      controller_->OnTabLoadingChange(tab_id_, isLoading, canGoBack, canGoForward);
    }
  }

  void OnLoadEnd(CefRefPtr<CefBrowser> browser,
                 CefRefPtr<CefFrame> frame,
                 int /*httpStatusCode*/) override {
    if (is_shell_ || !frame || !frame->IsMain()) return;
    const std::string url = frame->GetURL().ToString();
    const auto cosmetic = controller_->Adblock()->GetCosmetic(url);

    if (!cosmetic.css.empty()) {
      const std::string js =
          "(() => { const s = document.createElement('style'); s.textContent = '" +
          EscapeForJsString(cosmetic.css) +
          "'; (document.head || document.documentElement).appendChild(s); })();";
      frame->ExecuteJavaScript(js, url, 0);
    }

    if (!cosmetic.script.empty()) {
      frame->ExecuteJavaScript(cosmetic.script, url, 0);
    }

    if (controller_->SpotifyRulesEnabled() && url.find("open.spotify.com") != std::string::npos) {
      const std::string spotify_guard =
          "(() => {"
          "if (window.__zenithSpotifyShield) return;"
          "window.__zenithSpotifyShield = true;"
          "const origFetch = window.fetch;"
          "window.fetch = function(input, init) {"
          "  const t = typeof input === 'string' ? input : (input && input.url) || '';"
          "  if (/\\/ad-logic\\/|\\/ads\\/|adeventtracker|gabo-receiver-service/i.test(t)) {"
          "    return Promise.resolve(new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));"
          "  }"
          "  return origFetch.apply(this, arguments);"
          "};"
          "})();";
      frame->ExecuteJavaScript(spotify_guard, url, 0);
    }
  }

  void OnFindResult(CefRefPtr<CefBrowser> /*browser*/,
                    int /*identifier*/,
                    int count,
                    const CefRect& /*selectionRect*/,
                    int activeMatchOrdinal,
                    bool finalUpdate) override {
    if (!is_shell_ && !is_peek_ && finalUpdate) {
      controller_->OnTabFindResult(tab_id_, count, activeMatchOrdinal);
    }
  }

  bool OnBeforeBrowse(CefRefPtr<CefBrowser> browser,
                      CefRefPtr<CefFrame> frame,
                      CefRefPtr<CefRequest> /*request*/,
                      bool /*user_gesture*/,
                      bool /*is_redirect*/) override {
    if (auto router = controller_->MessageRouter()) {
      router->OnBeforeBrowse(browser, frame);
    }
    return false;
  }

  CefRefPtr<CefResourceRequestHandler> GetResourceRequestHandler(
      CefRefPtr<CefBrowser> /*browser*/,
      CefRefPtr<CefFrame> /*frame*/,
      CefRefPtr<CefRequest> /*request*/,
      bool /*is_navigation*/,
      bool /*is_download*/,
      const CefString& /*request_initiator*/,
      bool& /*disable_default_handling*/) override {
    if (is_shell_) return nullptr;
    return new TabResourceHandler(controller_);
  }

  void OnRenderProcessTerminated(CefRefPtr<CefBrowser> browser,
                                 TerminationStatus /*status*/,
                                 int /*error_code*/,
                                 const CefString& /*error_string*/) override {
    if (auto router = controller_->MessageRouter()) {
      router->OnRenderProcessTerminated(browser);
    }
  }

  bool OnProcessMessageReceived(CefRefPtr<CefBrowser> browser,
                                CefRefPtr<CefFrame> frame,
                                CefProcessId source_process,
                                CefRefPtr<CefProcessMessage> message) override {
    if (auto router = controller_->MessageRouter()) {
      return router->OnProcessMessageReceived(browser, frame, source_process, message);
    }
    return false;
  }

  bool OnBeforeDownload(CefRefPtr<CefBrowser> /*browser*/,
                        CefRefPtr<CefDownloadItem> download_item,
                        const CefString& suggested_name,
                        CefRefPtr<CefBeforeDownloadCallback> callback) override {
    const std::string id = "dl-" + std::to_string(download_item->GetId());
    controller_->RecordDownload({
        {"id", id},
        {"filename", suggested_name.ToString()},
        {"url", download_item->GetURL().ToString()},
        {"savePath", ""},
        {"totalBytes", download_item->GetTotalBytes()},
        {"receivedBytes", 0},
        {"state", "progressing"},
    });
    callback->Continue(suggested_name, true);
    return true;
  }

  void OnDownloadUpdated(CefRefPtr<CefBrowser> /*browser*/,
                         CefRefPtr<CefDownloadItem> download_item,
                         CefRefPtr<CefDownloadItemCallback> /*callback*/) override {
    const std::string id = "dl-" + std::to_string(download_item->GetId());
    std::string state = "progressing";
    if (download_item->IsComplete()) state = "completed";
    else if (download_item->IsCanceled()) state = "cancelled";
    else if (download_item->IsInterrupted()) state = "interrupted";

    controller_->UpdateDownload(id, {
        {"savePath", download_item->GetFullPath().ToString()},
        {"receivedBytes", download_item->GetReceivedBytes()},
        {"totalBytes", download_item->GetTotalBytes()},
        {"state", state},
    });
  }

  void OnDraggableRegionsChanged(CefRefPtr<CefBrowser> /*browser*/,
                                 CefRefPtr<CefFrame> frame,
                                 const std::vector<CefDraggableRegion>& regions) override {
    if (is_shell_ && frame && frame->IsMain()) {
      controller_->OnDraggableRegionsChanged(regions);
    }
  }

 private:
  BrowserController* controller_;
  std::string tab_id_;
  bool is_shell_;
  bool is_peek_;
  IMPLEMENT_REFCOUNTING(ZenithClientBase);
};

class ZenithWindowDelegate : public CefWindowDelegate {
 public:
  ZenithWindowDelegate(
      BrowserController* controller,
      CefRefPtr<CefBrowserView> shell_view,
      CefRefPtr<CefPanel> tab_panel,
      CefRefPtr<CefPanel> peek_panel,
      std::function<void(CefRefPtr<CefWindow>, CefRefPtr<CefOverlayController>, CefRefPtr<CefOverlayController>)>
          on_created)
      : controller_(controller),
        shell_view_(shell_view),
        tab_panel_(tab_panel),
        peek_panel_(peek_panel),
        on_created_(std::move(on_created)) {}

  void OnWindowCreated(CefRefPtr<CefWindow> window) override {
    window->SetTitle("Zenith Browser");
    window->AddChildView(shell_view_);
    auto tab_ov = window->AddOverlayView(tab_panel_, CEF_DOCKING_MODE_CUSTOM, true);
    auto peek_ov = window->AddOverlayView(peek_panel_, CEF_DOCKING_MODE_CUSTOM, true);
    on_created_(window, tab_ov, peek_ov);
    window->Show();
    shell_view_->RequestFocus();
  }

  void OnWindowBoundsChanged(CefRefPtr<CefWindow> /*window*/,
                             const CefRect& /*new_bounds*/) override {
    controller_->OnWindowBoundsChanged();
  }

  bool IsFrameless(CefRefPtr<CefWindow> /*window*/) override { return true; }

  CefSize GetPreferredSize(CefRefPtr<CefView> /*view*/) override {
    return CefSize(1420, 900);
  }

  bool CanClose(CefRefPtr<CefWindow> /*window*/) override {
    controller_->Shutdown();
    return true;
  }

  void OnWindowDestroyed(CefRefPtr<CefWindow> /*window*/) override {
    CefQuitMessageLoop();
  }

 private:
  BrowserController* controller_;
  CefRefPtr<CefBrowserView> shell_view_;
  CefRefPtr<CefPanel> tab_panel_;
  CefRefPtr<CefPanel> peek_panel_;
  std::function<void(CefRefPtr<CefWindow>, CefRefPtr<CefOverlayController>, CefRefPtr<CefOverlayController>)>
      on_created_;
  IMPLEMENT_REFCOUNTING(ZenithWindowDelegate);
};

}  // namespace

BrowserController::BrowserController(std::shared_ptr<StateStore> store,
                                     std::shared_ptr<AdblockBridge> adblock,
                                     std::filesystem::path ui_dir)
    : store_(std::move(store)), adblock_(std::move(adblock)), ui_dir_(std::move(ui_dir)) {
  CefMessageRouterConfig config;
  message_router_ = CefMessageRouterBrowserSide::Create(config);
  message_router_->AddHandler(this, false);
}

void BrowserController::InitializeWindow() {
  CEF_REQUIRE_UI_THREAD();

  const auto& cfg = store_->State()["config"];
  sidebar_collapsed_ = cfg.value("browser.ui.sidebarAutoCollapse", false);
  top_bar_collapsed_ = cfg.value("browser.ui.topBarAutoHide", false);
  sidebar_width_ = cfg.value("browser.ui.sidebarWidth", 256);

  CefBrowserSettings settings;
  CefRefPtr<CefClient> shell_client = new ZenithClientBase(this, "", true);
  shell_view_ = CefBrowserView::CreateBrowserView(
      shell_client, "zenith://shell/index.html", settings, nullptr, nullptr, nullptr);

  tab_panel_ = CefPanel::CreatePanel(nullptr);
  CefBoxLayoutSettings box_settings;
  box_settings.horizontal = true;
  box_settings.between_child_spacing = 6;
  tab_layout_ = tab_panel_->SetToBoxLayout(box_settings);

  peek_panel_ = CefPanel::CreatePanel(nullptr);
  peek_panel_->SetToFillLayout();

  CefWindow::CreateTopLevelWindow(new ZenithWindowDelegate(
      this,
      shell_view_,
      tab_panel_,
      peek_panel_,
      [this](CefRefPtr<CefWindow> win,
             CefRefPtr<CefOverlayController> tab_ov,
             CefRefPtr<CefOverlayController> peek_ov) {
        window_ = win;
        tab_overlay_ = tab_ov;
        peek_overlay_ = peek_ov;
        if (peek_overlay_) peek_overlay_->SetVisible(false);

        if (store_->State()["tabs"].empty()) {
          CreateTab("zenith://newtab");
        } else {
          std::string active = store_->State()["activeTabId"].is_string()
                                   ? store_->State()["activeTabId"].get<std::string>()
                                   : "";
          if (active.empty()) active = store_->State()["tabs"][0]["id"].get<std::string>();
          SwitchTab(active);
        }
      }));
}

void BrowserController::Shutdown() {
  ClosePeek();
  store_->Save();
  for (auto& [id, live] : live_tabs_) {
    live.devtools_reg = nullptr;
    if (live.browser) {
      live.browser->GetHost()->CloseBrowser(true);
    }
  }
  live_tabs_.clear();
}

void BrowserController::OnShellBrowserCreated(CefRefPtr<CefBrowser> browser) {
  shell_browser_ = browser;
  PushStateToShell();
}

void BrowserController::OnTabBrowserCreated(const std::string& tab_id,
                                            CefRefPtr<CefBrowser> browser) {
  auto& live = live_tabs_[tab_id];
  live.browser = browser;
  if (auto host = browser->GetHost()) {
    live.devtools_reg =
        host->AddDevToolsMessageObserver(new ThumbnailObserver(this, tab_id));
  }
  LayoutTabOverlay();
  PushStateToShell();
}

void BrowserController::OnTabTitleChange(const std::string& tab_id, const std::string& title) {
  UpdateTabField(tab_id, {{"title", title}});
}

void BrowserController::OnTabAddressChange(const std::string& tab_id, const std::string& url) {
  if (url.rfind("zenith://pdf", 0) == 0) {
    UpdateTabField(tab_id, {{"url", url}});
    return;
  }
  const std::string normalized = NormalizePdfIfNeeded(url);
  if (normalized != url) {
    NavigateTab(normalized, tab_id);
    return;
  }
  UpdateTabField(tab_id, {{"url", url}});
}

void BrowserController::OnTabLoadingChange(const std::string& tab_id,
                                           bool is_loading,
                                           bool can_back,
                                           bool can_fwd) {
  UpdateTabField(tab_id, {{"isLoading", is_loading},
                          {"canGoBack", can_back},
                          {"canGoForward", can_fwd}});
  if (!is_loading) {
    CaptureTabThumbnail(tab_id);
  }
}

void BrowserController::OnTabFaviconChange(const std::string& tab_id, const std::string& icon_url) {
  UpdateTabField(tab_id, {{"favicon", icon_url}});
}

void BrowserController::OnTabFindResult(const std::string& /*tab_id*/,
                                        int count,
                                        int active_ordinal) {
  if (!shell_browser_) return;
  const nlohmann::json status = {{"activeMatchOrdinal", active_ordinal}, {"matches", count}};
  shell_browser_->GetMainFrame()->ExecuteJavaScript(
      "window.__zenithOnFindStatus && window.__zenithOnFindStatus(" + status.dump() + ");",
      "zenith://shell/index.html",
      0);
}

void BrowserController::OnDraggableRegionsChanged(const std::vector<CefDraggableRegion>& regions) {
  if (window_) {
    window_->SetDraggableRegions(regions);
  }
}

void BrowserController::OnWindowBoundsChanged() {
  LayoutTabOverlay();
}

void BrowserController::OnPopupRequested(const std::string& url) {
  CefPostTask(TID_UI, base::BindOnce(&BrowserController::CreateTab, this, url, "", false, ""));
}

void BrowserController::OnCustomZapRule(const std::string& rule) {
  auto& rules = store_->State()["customCosmeticRules"];
  if (std::find(rules.begin(), rules.end(), rule) == rules.end()) {
    rules.push_back(rule);
    store_->Save();
    const auto& cfg = store_->State()["config"];
    adblock_->Initialize(cfg.value("browser.adblock.enabled", true),
                         cfg.value("browser.adblock.spotifyRules", true),
                         rules.get<std::vector<std::string>>(),
                         true);
  }
}

void BrowserController::OnScreenshotCaptured(const std::string& tab_id,
                                             const std::string& data_url) {
  UpdateTabField(tab_id, {{"previewDataUrl", data_url}});
}

void BrowserController::RecordDownload(const nlohmann::json& dl_item) {
  downloads_.insert(downloads_.begin(), dl_item);
  if (downloads_.size() > 50) downloads_.pop_back();
  PushStateToShell();
}

void BrowserController::UpdateDownload(const std::string& id, const nlohmann::json& patch) {
  for (auto& d : downloads_) {
    if (d["id"] == id) {
      for (auto& [k, v] : patch.items()) d[k] = v;
      break;
    }
  }
  PushStateToShell();
}

void BrowserController::CreateSpace(const std::string& name,
                                    const std::string& color,
                                    const std::string& icon) {
  const std::string id = NextId("space");
  store_->State()["spaces"].push_back({
      {"id", id},
      {"name", name.empty() ? "Space" : name},
      {"color", color.empty() ? "#8f7ef7" : color},
      {"icon", icon.empty() ? "compass" : icon},
  });
  store_->Save();
  SwitchSpace(id);
}

void BrowserController::SwitchSpace(const std::string& space_id) {
  bool found = false;
  for (const auto& sp : store_->State()["spaces"]) {
    if (sp["id"] == space_id) {
      found = true;
      break;
    }
  }
  if (!found) return;

  store_->State()["activeSpaceId"] = space_id;
  store_->State()["splitTabId"] = nullptr;

  std::string first_in_space;
  for (const auto& t : store_->State()["tabs"]) {
    if (t.value("spaceId", "space-personal") == space_id) {
      first_in_space = t["id"].get<std::string>();
      break;
    }
  }

  if (first_in_space.empty()) {
    CreateTab("zenith://newtab", "", false, space_id);
  } else {
    SwitchTab(first_in_space);
  }
}

void BrowserController::DeleteSpace(const std::string& space_id) {
  auto& spaces = store_->State()["spaces"];
  if (spaces.size() <= 1) return;

  std::string fallback_id;
  for (const auto& sp : spaces) {
    if (sp["id"] != space_id) {
      fallback_id = sp["id"].get<std::string>();
      break;
    }
  }

  for (auto& t : store_->State()["tabs"]) {
    if (t.value("spaceId", "") == space_id) t["spaceId"] = fallback_id;
  }
  for (auto& f : store_->State()["folders"]) {
    if (f.value("spaceId", "") == space_id) f["spaceId"] = fallback_id;
  }

  for (auto it = spaces.begin(); it != spaces.end(); ++it) {
    if ((*it)["id"] == space_id) {
      spaces.erase(it);
      break;
    }
  }
  if (store_->State()["activeSpaceId"] == space_id) {
    SwitchSpace(fallback_id);
  } else {
    store_->Save();
    PushStateToShell();
  }
}

void BrowserController::CreateTab(const std::string& url,
                                  const std::string& folder_id,
                                  bool is_pinned,
                                  const std::string& space_id) {
  CEF_REQUIRE_UI_THREAD();
  const std::string id = NextId("tab");
  const std::string final_url = NormalizePdfIfNeeded(url);
  const std::string resolved_space =
      space_id.empty() ? store_->State().value("activeSpaceId", "space-personal") : space_id;

  nlohmann::json tab = {
      {"id", id},
      {"title", final_url == "zenith://config" ? "zenith://config" : final_url == "zenith://newtab" ? "New Tab" : final_url},
      {"url", final_url},
      {"spaceId", resolved_space},
      {"isPinned", is_pinned},
      {"folderId", folder_id.empty() ? nlohmann::json(nullptr) : nlohmann::json(folder_id)},
      {"isUnloaded", true},
      {"isLoading", false},
      {"isAudible", false},
      {"isMuted", false},
      {"lastActiveAt", 0},
      {"canGoBack", false},
      {"canGoForward", false},
  };
  store_->State()["tabs"].push_back(tab);
  store_->State()["activeSpaceId"] = resolved_space;
  store_->State()["activeTabId"] = id;
  store_->Save();
  SwitchTab(id);
}

void BrowserController::SwitchTab(const std::string& tab_id) {
  CEF_REQUIRE_UI_THREAD();
  auto& tabs = store_->State()["tabs"];
  nlohmann::json* target = nullptr;
  for (auto& t : tabs) {
    if (t["id"] == tab_id) {
      target = &t;
      break;
    }
  }
  if (!target) return;

  if (store_->State()["activeTabId"].is_string()) {
    const std::string prev = store_->State()["activeTabId"].get<std::string>();
    if (prev != tab_id) {
      CaptureTabThumbnail(prev);
    }
  }

  store_->State()["activeTabId"] = tab_id;
  store_->State()["activeSpaceId"] = target->value("spaceId", "space-personal");

  const std::string url = target->value("url", "zenith://newtab");
  if (!IsInternalUrl(url) &&
      (live_tabs_.find(tab_id) == live_tabs_.end() || target->value("isUnloaded", true))) {
    WakeTab(tab_id);
  }

  zapper_active_ = false;
  LayoutTabOverlay();
  PushStateToShell();
}

void BrowserController::CloseTab(const std::string& tab_id) {
  CEF_REQUIRE_UI_THREAD();
  auto& tabs = store_->State()["tabs"];
  int idx = -1;
  for (size_t i = 0; i < tabs.size(); ++i) {
    if (tabs[i]["id"] == tab_id) {
      idx = static_cast<int>(i);
      break;
    }
  }
  if (idx == -1) return;

  nlohmann::json closing = tabs[idx];
  closing["isUnloaded"] = true;
  closed_tabs_.insert(closed_tabs_.begin(), closing);
  if (closed_tabs_.size() > 25) closed_tabs_.pop_back();

  if (store_->State()["splitTabId"].is_string() &&
      store_->State()["splitTabId"].get<std::string>() == tab_id) {
    store_->State()["splitTabId"] = nullptr;
  }

  DestroyTabBrowser(tab_id);
  tabs.erase(tabs.begin() + idx);

  if (tabs.empty()) {
    store_->State()["activeTabId"] = nullptr;
    CreateTab("zenith://newtab");
    return;
  }

  if (store_->State()["activeTabId"] == tab_id) {
    const int next_idx = std::min(idx, static_cast<int>(tabs.size()) - 1);
    SwitchTab(tabs[next_idx]["id"].get<std::string>());
  } else {
    store_->Save();
    LayoutTabOverlay();
    PushStateToShell();
  }
}

void BrowserController::ReopenClosedTab() {
  if (closed_tabs_.empty()) return;
  auto last = closed_tabs_.front();
  closed_tabs_.erase(closed_tabs_.begin());
  const std::string fid = last["folderId"].is_string() ? last["folderId"].get<std::string>() : "";
  const std::string sid = last.value("spaceId", "");
  CreateTab(last.value("url", "zenith://newtab"), fid, last.value("isPinned", false), sid);
}

void BrowserController::NavigateTab(const std::string& url, const std::string& tab_id) {
  CEF_REQUIRE_UI_THREAD();
  std::string target_id = tab_id;
  if (target_id.empty() && store_->State()["activeTabId"].is_string()) {
    target_id = store_->State()["activeTabId"].get<std::string>();
  }
  if (target_id.empty()) return;

  const std::string final_url = NormalizePdfIfNeeded(url);
  UpdateTabField(target_id, {
      {"url", final_url},
      {"title", final_url == "zenith://config" ? "zenith://config" : final_url == "zenith://newtab" ? "New Tab" : final_url},
  });

  if (IsInternalUrl(final_url)) {
    DestroyTabBrowser(target_id);
    UpdateTabField(target_id, {{"isUnloaded", false}, {"isLoading", false}});
    LayoutTabOverlay();
    PushStateToShell();
    return;
  }

  auto it = live_tabs_.find(target_id);
  if (it == live_tabs_.end() || !it->second.browser) {
    WakeTab(target_id);
  } else {
    it->second.browser->GetMainFrame()->LoadURL(ToLoadableUrl(final_url));
  }
  LayoutTabOverlay();
  PushStateToShell();
}

void BrowserController::UnloadTab(const std::string& tab_id) {
  if (store_->State()["splitTabId"].is_string() &&
      store_->State()["splitTabId"].get<std::string>() == tab_id) {
    store_->State()["splitTabId"] = nullptr;
  }
  DestroyTabBrowser(tab_id);
  UpdateTabField(tab_id, {{"isUnloaded", true}, {"isLoading", false}, {"isAudible", false}});
  LayoutTabOverlay();
}

void BrowserController::HibernateInactiveTabs() {
  const std::string active = store_->State()["activeTabId"].is_string()
                                 ? store_->State()["activeTabId"].get<std::string>()
                                 : "";
  const std::string split = store_->State()["splitTabId"].is_string()
                                ? store_->State()["splitTabId"].get<std::string>()
                                : "";
  std::vector<std::string> targets;
  for (const auto& t : store_->State()["tabs"]) {
    const std::string id = t["id"];
    if (id != active && id != split && !t.value("isPinned", false) &&
        !t.value("isUnloaded", true) && !IsInternalUrl(t.value("url", ""))) {
      targets.push_back(id);
    }
  }
  for (const auto& id : targets) {
    UnloadTab(id);
  }
}

void BrowserController::SetSplitTab(const std::string& tab_id) {
  const std::string active = store_->State()["activeTabId"].is_string()
                                 ? store_->State()["activeTabId"].get<std::string>()
                                 : "";
  const std::string current_split = store_->State()["splitTabId"].is_string()
                                        ? store_->State()["splitTabId"].get<std::string>()
                                        : "";
  if (tab_id.empty() || tab_id == active || tab_id == current_split) {
    store_->State()["splitTabId"] = nullptr;
  } else {
    store_->State()["splitTabId"] = tab_id;
    WakeTab(tab_id);
  }
  LayoutTabOverlay();
  PushStateToShell();
}

void BrowserController::OpenPeek(const std::string& url) {
  CEF_REQUIRE_UI_THREAD();
  ClosePeek();
  peek_url_ = NormalizePdfIfNeeded(url);

  CefBrowserSettings settings;
  CefRefPtr<CefClient> client = new ZenithClientBase(this, "", false, true);
  peek_view_ = CefBrowserView::CreateBrowserView(
      client, ToLoadableUrl(peek_url_), settings, nullptr, nullptr, nullptr);
  if (peek_panel_) {
    peek_panel_->AddChildView(peek_view_);
  }
  LayoutTabOverlay();
  PushStateToShell();
}

void BrowserController::ClosePeek() {
  if (peek_panel_ && peek_view_) {
    peek_panel_->RemoveChildView(peek_view_);
  }
  if (peek_view_) {
    if (auto b = peek_view_->GetBrowser()) {
      b->GetHost()->CloseBrowser(true);
    }
    peek_view_ = nullptr;
  }
  peek_browser_ = nullptr;
  peek_url_.clear();
  if (peek_overlay_) peek_overlay_->SetVisible(false);
  LayoutTabOverlay();
  PushStateToShell();
}

void BrowserController::PromotePeekToTab() {
  if (peek_url_.empty()) return;
  const std::string url = peek_url_;
  ClosePeek();
  CreateTab(url);
}

void BrowserController::WakeTab(const std::string& tab_id) {
  CEF_REQUIRE_UI_THREAD();
  std::string url = "zenith://newtab";
  for (auto& t : store_->State()["tabs"]) {
    if (t["id"] == tab_id) {
      url = t.value("url", "zenith://newtab");
      t["isUnloaded"] = false;
      break;
    }
  }
  if (IsInternalUrl(url)) return;

  CefBrowserSettings settings;
  CefRefPtr<CefClient> client = new ZenithClientBase(this, tab_id, false);
  CefRefPtr<CefBrowserView> view = CefBrowserView::CreateBrowserView(
      client, ToLoadableUrl(url), settings, nullptr, nullptr, nullptr);
  live_tabs_[tab_id] = {view, nullptr, nullptr};
  if (tab_panel_) {
    tab_panel_->AddChildView(view);
  }
}

void BrowserController::DestroyTabBrowser(const std::string& tab_id) {
  auto it = live_tabs_.find(tab_id);
  if (it == live_tabs_.end()) return;
  it->second.devtools_reg = nullptr;
  if (tab_panel_ && it->second.view) {
    tab_panel_->RemoveChildView(it->second.view);
  }
  if (it->second.browser) {
    it->second.browser->GetHost()->CloseBrowser(true);
  }
  live_tabs_.erase(it);
}

void BrowserController::CaptureTabThumbnail(const std::string& tab_id) {
  if (!store_->State()["config"].value("browser.tabs.hoverPreview", true)) return;
  auto it = live_tabs_.find(tab_id);
  if (it == live_tabs_.end() || !it->second.browser) return;
  auto host = it->second.browser->GetHost();
  if (!host) return;

  CefRefPtr<CefDictionaryValue> params = CefDictionaryValue::Create();
  params->SetString("format", "jpeg");
  params->SetInt("quality", 50);
  host->ExecuteDevToolsMethod(0, "Page.captureScreenshot", params);
}

void BrowserController::LayoutTabOverlay() {
  if (!window_ || !tab_overlay_) return;
  const std::string active_id = store_->State()["activeTabId"].is_string()
                                    ? store_->State()["activeTabId"].get<std::string>()
                                    : "";
  const std::string split_id = store_->State()["splitTabId"].is_string()
                                   ? store_->State()["splitTabId"].get<std::string>()
                                   : "";

  std::string active_url;
  for (const auto& t : store_->State()["tabs"]) {
    if (t["id"] == active_id) {
      active_url = t.value("url", "");
      break;
    }
  }

  const bool hide_all =
      overlay_active_ || !peek_url_.empty() || active_id.empty() || IsInternalUrl(active_url);

  for (auto& [id, live] : live_tabs_) {
    if (!live.view) continue;
    const bool show = !hide_all && (id == active_id || (!split_id.empty() && id == split_id));
    live.view->SetVisible(show);
    if (tab_layout_) {
      tab_layout_->SetFlexForView(live.view, show ? 1 : 0);
    }
  }

  const CefRect win_bounds = window_->GetClientAreaBoundsInScreen();

  if (peek_overlay_) {
    if (!peek_url_.empty() && !overlay_active_) {
      const int pw = std::max(420, static_cast<int>(win_bounds.width * 0.74));
      const int ph = std::max(340, static_cast<int>(win_bounds.height * 0.74));
      const int px = (win_bounds.width - pw) / 2;
      const int py = (win_bounds.height - ph) / 2 + 24;
      peek_overlay_->SetVisible(true);
      peek_overlay_->SetBounds(CefRect(px, py, pw, ph));
    } else {
      peek_overlay_->SetVisible(false);
    }
  }

  if (hide_all) {
    tab_overlay_->SetVisible(false);
    return;
  }

  const int avail_w = std::max(200, win_bounds.width - sidebar_width_ - 8);
  const int avail_h = std::max(160, win_bounds.height - top_bar_height_ - 8);

  int target_w = avail_w;
  int target_h = avail_h;
  if (responsive_preset_ == "mobile") {
    target_w = std::min(390, avail_w);
    target_h = std::min(844, avail_h);
  } else if (responsive_preset_ == "tablet") {
    target_w = std::min(768, avail_w);
    target_h = std::min(1024, avail_h);
  } else if (responsive_preset_ == "custom") {
    target_w = std::min(custom_width_, avail_w);
    target_h = std::min(custom_height_, avail_h);
  }

  const int x = sidebar_width_ + (avail_w - target_w) / 2;
  const int y = top_bar_height_ + (avail_h - target_h) / 2;

  tab_overlay_->SetVisible(true);
  tab_overlay_->SetBounds(CefRect(x, y, target_w, target_h));
  if (tab_panel_) tab_panel_->Layout();
}

void BrowserController::PushStateToShell() {
  if (!shell_browser_) return;
  const std::string payload = BuildSnapshot().dump();
  const std::string js =
      "window.__zenithOnState && window.__zenithOnState('" + EscapeForJsString(payload) + "');";
  shell_browser_->GetMainFrame()->ExecuteJavaScript(js, "zenith://shell/index.html", 0);
}

int BrowserController::ReadProcessMemoryMb() const {
#if defined(_WIN32)
  PROCESS_MEMORY_COUNTERS pmc;
  if (K32GetProcessMemoryInfo(GetCurrentProcess(), &pmc, sizeof(pmc))) {
    return static_cast<int>(pmc.WorkingSetSize / (1024 * 1024));
  }
  return 0;
#else
  std::ifstream in("/proc/self/statm");
  long total_pages = 0;
  long rss_pages = 0;
  if (in >> total_pages >> rss_pages) {
    const long page_size = sysconf(_SC_PAGESIZE);
    return static_cast<int>((rss_pages * page_size) / (1024 * 1024));
  }
  return 0;
#endif
}

nlohmann::json BrowserController::BuildSnapshot() const {
  const auto& s = store_->State();
  int unloaded = 0;
  for (const auto& t : s["tabs"]) {
    if (t.value("isUnloaded", true)) unloaded++;
  }
  const int mem_mb = ReadProcessMemoryMb();
  return {
      {"spaces", s["spaces"]},
      {"activeSpaceId", s["activeSpaceId"]},
      {"tabs", s["tabs"]},
      {"folders", s["folders"]},
      {"activeTabId", s["activeTabId"]},
      {"splitTabId", s["splitTabId"]},
      {"peekUrl", peek_url_.empty() ? nlohmann::json(nullptr) : nlohmann::json(peek_url_)},
      {"downloads", downloads_},
      {"extensions", s["extensions"]},
      {"config", s["config"]},
      {"shortcuts", s["shortcuts"]},
      {"bangs", s["bangs"]},
      {"perf",
       {{"totalMemoryMb", mem_mb},
        {"activeTabMemoryMb", mem_mb},
        {"activeTabCpuPercent", 0},
        {"loadedTabs", static_cast<int>(live_tabs_.size())},
        {"unloadedTabs", unloaded},
        {"blockedCount", adblock_->TotalBlocked()},
        {"adblockEngine", "native-rust"}}},
      {"sidebarCollapsed", sidebar_collapsed_},
      {"topBarCollapsed", top_bar_collapsed_},
      {"zapperActive", zapper_active_},
      {"responsivePreset", responsive_preset_},
      {"customViewport", {{"width", custom_width_}, {"height", custom_height_}}},
  };
}

void BrowserController::UpdateTabField(const std::string& tab_id, const nlohmann::json& patch) {
  for (auto& t : store_->State()["tabs"]) {
    if (t["id"] == tab_id) {
      for (auto& [k, v] : patch.items()) t[k] = v;
      break;
    }
  }
  store_->Save();
  PushStateToShell();
}

bool BrowserController::IsInternalUrl(const std::string& url) const {
  return url == "zenith://newtab" || url == "zenith://config";
}

std::string BrowserController::NormalizePdfIfNeeded(const std::string& url) const {
  if (url.rfind("zenith://", 0) == 0) return url;
  const auto qpos = url.find('?');
  const std::string base = qpos == std::string::npos ? url : url.substr(0, qpos);
  if (base.size() >= 4) {
    std::string ext = base.substr(base.size() - 4);
    std::transform(ext.begin(), ext.end(), ext.begin(), ::tolower);
    if (ext == ".pdf") {
      return "zenith://pdf/pdf.html?file=" + url + "&theme=" + PdfTheme();
    }
  }
  return url;
}

std::string BrowserController::ToLoadableUrl(const std::string& url) const {
  if (url.rfind("zenith://pdf?", 0) == 0) {
    return "zenith://pdf/pdf.html" + url.substr(12);
  }
  return url;
}

bool BrowserController::SpotifyRulesEnabled() const {
  return store_->State()["config"].value("browser.adblock.spotifyRules", true);
}

std::string BrowserController::PdfTheme() const {
  return store_->State()["config"].value("browser.pdf.theme", "dark");
}

CefRefPtr<CefBrowser> BrowserController::GetActiveTabBrowser() const {
  if (!store_->State()["activeTabId"].is_string()) return nullptr;
  const std::string active_id = store_->State()["activeTabId"].get<std::string>();
  auto it = live_tabs_.find(active_id);
  return it != live_tabs_.end() ? it->second.browser : nullptr;
}

void BrowserController::OpenLocalFile(const std::string& path) const {
  if (path.empty()) return;
#if defined(_WIN32)
  const int wlen = MultiByteToWideChar(CP_UTF8, 0, path.c_str(), -1, nullptr, 0);
  if (wlen > 0) {
    std::wstring wpath(static_cast<size_t>(wlen), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, path.c_str(), -1, wpath.data(), wlen);
    ShellExecuteW(nullptr, L"open", wpath.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
  }
#else
  pid_t pid = fork();
  if (pid == 0) {
    execlp("xdg-open", "xdg-open", path.c_str(), nullptr);
    _exit(1);
  }
#endif
}

void BrowserController::RunCustomFind(CefRefPtr<CefBrowser> browser,
                                      const nlohmann::json& opts,
                                      bool forward) {
  nlohmann::json payload = opts;
  payload["forward"] = forward;
  const std::string script =
      "(() => {"
      "const opts = " + payload.dump() + ";"
      "document.querySelectorAll('mark[data-zenith-find]').forEach(m => {"
      "  const p = m.parentNode;"
      "  if (p) { p.replaceChild(document.createTextNode(m.textContent || ''), m); p.normalize(); }"
      "});"
      "if (!opts.query) return;"
      "let pat = opts.regex ? opts.query : opts.query.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');"
      "if (opts.wholeWord) pat = '\\\\b(?:' + pat + ')\\\\b';"
      "let rx; try { rx = new RegExp(pat, opts.matchCase ? 'g' : 'gi'); } catch { return; }"
      "const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);"
      "const nodes = []; let n;"
      "while ((n = w.nextNode())) {"
      "  if (!n.nodeValue || !n.parentElement) continue;"
      "  const tag = n.parentElement.tagName;"
      "  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;"
      "  if (rx.test(n.nodeValue)) nodes.push(n);"
      "  rx.lastIndex = 0;"
      "}"
      "const marks = [];"
      "for (const tn of nodes) {"
      "  const txt = tn.nodeValue || ''; const frag = document.createDocumentFragment();"
      "  let last = 0; rx.lastIndex = 0; let m;"
      "  while ((m = rx.exec(txt)) !== null) {"
      "    if (m[0].length === 0) { rx.lastIndex++; continue; }"
      "    if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));"
      "    const mk = document.createElement('mark');"
      "    mk.dataset.zenithFind = '1';"
      "    mk.style.background = opts.highlightAll ? 'rgba(255,214,0,0.55)' : 'rgba(157,140,255,0.45)';"
      "    mk.style.color = '#111'; mk.textContent = m[0];"
      "    marks.push(mk); frag.appendChild(mk); last = m.index + m[0].length;"
      "  }"
      "  if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));"
      "  tn.parentNode.replaceChild(frag, tn);"
      "}"
      "if (marks.length > 0) {"
      "  const cur = typeof window.__zenithFindIdx === 'number' ? window.__zenithFindIdx : -1;"
      "  const nxt = opts.forward ? (cur + 1) % marks.length : (cur - 1 + marks.length) % marks.length;"
      "  window.__zenithFindIdx = nxt;"
      "  marks[nxt].style.background = '#ff7b54';"
      "  marks[nxt].scrollIntoView({ block: 'center', behavior: 'smooth' });"
      "}"
      "})();";
  browser->GetMainFrame()->ExecuteJavaScript(script, browser->GetMainFrame()->GetURL(), 0);
}

bool BrowserController::OnQuery(CefRefPtr<CefBrowser> /*browser*/,
                                CefRefPtr<CefFrame> /*frame*/,
                                int64_t /*query_id*/,
                                const CefString& request,
                                bool /*persistent*/,
                                CefRefPtr<Callback> callback) {
  try {
    const auto msg = nlohmann::json::parse(request.ToString());
    const std::string method = msg.at("method").get<std::string>();
    const auto args = msg.value("args", nlohmann::json::object());

    if (method == "getState") {
      callback->Success(BuildSnapshot().dump());
      return true;
    }
    if (method == "createSpace") {
      CreateSpace(args.value("name", "Space"),
                  args.value("color", "#8f7ef7"),
                  args.value("icon", "compass"));
      callback->Success("ok");
      return true;
    }
    if (method == "switchSpace") {
      SwitchSpace(args.at("spaceId"));
      callback->Success("ok");
      return true;
    }
    if (method == "deleteSpace") {
      DeleteSpace(args.at("spaceId"));
      callback->Success("ok");
      return true;
    }
    if (method == "createTab") {
      CreateTab(args.value("url", "zenith://newtab"),
                args.value("folderId", ""),
                args.value("isPinned", false),
                args.value("spaceId", ""));
      callback->Success("ok");
      return true;
    }
    if (method == "switchTab") {
      SwitchTab(args.at("tabId"));
      callback->Success("ok");
      return true;
    }
    if (method == "closeTab") {
      CloseTab(args.at("tabId"));
      callback->Success("ok");
      return true;
    }
    if (method == "reopenClosedTab") {
      ReopenClosedTab();
      callback->Success("ok");
      return true;
    }
    if (method == "navigate") {
      NavigateTab(args.at("url"), args.value("tabId", ""));
      callback->Success("ok");
      return true;
    }
    if (method == "goBack") {
      if (auto b = GetActiveTabBrowser(); b && b->CanGoBack()) b->GoBack();
      callback->Success("ok");
      return true;
    }
    if (method == "goForward") {
      if (auto b = GetActiveTabBrowser(); b && b->CanGoForward()) b->GoForward();
      callback->Success("ok");
      return true;
    }
    if (method == "reload") {
      if (auto b = GetActiveTabBrowser()) b->Reload();
      callback->Success("ok");
      return true;
    }
    if (method == "togglePinTab") {
      const std::string tid = args.at("tabId");
      for (auto& t : store_->State()["tabs"]) {
        if (t["id"] == tid) t["isPinned"] = !t.value("isPinned", false);
      }
      store_->Save();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "toggleMuteTab") {
      const std::string tid = args.at("tabId");
      for (auto& t : store_->State()["tabs"]) {
        if (t["id"] == tid) {
          const bool muted = !t.value("isMuted", false);
          t["isMuted"] = muted;
          if (auto it = live_tabs_.find(tid); it != live_tabs_.end() && it->second.browser) {
            it->second.browser->GetHost()->SetAudioMuted(muted);
          }
        }
      }
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "moveTabToFolder") {
      UpdateTabField(args.at("tabId"), {{"folderId", args["folderId"]}});
      callback->Success("ok");
      return true;
    }
    if (method == "unloadTab") {
      UnloadTab(args.at("tabId"));
      callback->Success("ok");
      return true;
    }
    if (method == "hibernateInactiveTabs") {
      HibernateInactiveTabs();
      callback->Success("ok");
      return true;
    }
    if (method == "setSplitTab") {
      SetSplitTab(args.value("tabId", ""));
      callback->Success("ok");
      return true;
    }
    if (method == "openPeek") {
      OpenPeek(args.at("url"));
      callback->Success("ok");
      return true;
    }
    if (method == "closePeek") {
      ClosePeek();
      callback->Success("ok");
      return true;
    }
    if (method == "promotePeekToTab") {
      PromotePeekToTab();
      callback->Success("ok");
      return true;
    }
    if (method == "createFolder") {
      store_->State()["folders"].push_back({
          {"id", NextId("folder")},
          {"name", args.value("name", "Folder")},
          {"color", args.value("color", "#8f7ef7")},
          {"spaceId", store_->State().value("activeSpaceId", "space-personal")},
          {"isCollapsed", false},
      });
      store_->Save();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "toggleFolderCollapse") {
      const std::string fid = args.at("folderId");
      for (auto& f : store_->State()["folders"]) {
        if (f["id"] == fid) f["isCollapsed"] = !f.value("isCollapsed", false);
      }
      store_->Save();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "setSidebarCollapsed") {
      sidebar_collapsed_ = args.at("collapsed");
      LayoutTabOverlay();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "setTopBarCollapsed") {
      top_bar_collapsed_ = args.at("collapsed");
      LayoutTabOverlay();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "setOverlayActive") {
      overlay_active_ = args.at("active");
      LayoutTabOverlay();
      callback->Success("ok");
      return true;
    }
    if (method == "setLayoutInsets") {
      sidebar_width_ = args.value("sidebarWidth", 256);
      top_bar_height_ = args.value("topBarHeight", 46);
      LayoutTabOverlay();
      callback->Success("ok");
      return true;
    }
    if (method == "findInPage") {
      if (auto b = GetActiveTabBrowser()) {
        const auto opts = args.at("options");
        const std::string q = opts.value("query", "");
        const bool forward = args.value("forward", true);
        if (q.empty()) {
          b->GetHost()->StopFinding(true);
        } else if (opts.value("regex", false) || opts.value("wholeWord", false)) {
          RunCustomFind(b, opts, forward);
        } else {
          b->GetHost()->Find(q, forward, opts.value("matchCase", false), false);
        }
      }
      callback->Success("ok");
      return true;
    }
    if (method == "stopFind") {
      if (auto b = GetActiveTabBrowser()) {
        b->GetHost()->StopFinding(true);
        b->GetMainFrame()->ExecuteJavaScript(
            "document.querySelectorAll('mark[data-zenith-find]').forEach(m=>{const p=m.parentNode;if(p){p.replaceChild(document.createTextNode(m.textContent||''),m);p.normalize();}});",
            b->GetMainFrame()->GetURL(),
            0);
      }
      callback->Success("ok");
      return true;
    }
    if (method == "toggleDevTools") {
      if (auto b = GetActiveTabBrowser()) {
        if (b->GetHost()->HasDevTools()) {
          b->GetHost()->CloseDevTools();
        } else {
          CefWindowInfo wi;
          CefBrowserSettings bs;
          b->GetHost()->ShowDevTools(wi, new ZenithClientBase(this, "", true), bs, CefPoint());
        }
      }
      callback->Success("ok");
      return true;
    }
    if (method == "toggleZapper") {
      zapper_active_ = !zapper_active_;
      if (auto b = GetActiveTabBrowser()) {
        const std::string script =
            "(() => {"
            "if (window.__zenithZapperCleanup) { window.__zenithZapperCleanup(); window.__zenithZapperCleanup = null; }"
            "if (!" + std::string(zapper_active_ ? "true" : "false") + ") return;"
            "const ov = document.createElement('div');"
            "Object.assign(ov.style,{position:'fixed',pointerEvents:'none',border:'2px solid #9d8cff',background:'rgba(124,108,240,0.16)',borderRadius:'4px',zIndex:'2147483647'});"
            "document.documentElement.appendChild(ov); let hov=null;"
            "const mv=e=>{const el=document.elementFromPoint(e.clientX,e.clientY);if(!el||el===ov||el===document.documentElement||el===document.body)return;hov=el;const r=el.getBoundingClientRect();ov.style.left=r.left+'px';ov.style.top=r.top+'px';ov.style.width=r.width+'px';ov.style.height=r.height+'px';};"
            "const ck=e=>{e.preventDefault();e.stopPropagation();if(hov){hov.style.setProperty('display','none','important');const idp=hov.id?'#'+CSS.escape(hov.id):'';const cls=typeof hov.className==='string'&&hov.className.trim()?'.'+hov.className.trim().split(/\\s+/).slice(0,2).map(CSS.escape).join('.'):'';console.log('__ZENITH_ZAP__:'+location.hostname+'##'+hov.tagName.toLowerCase()+idp+cls);}};"
            "const ky=e=>{if(e.key==='Escape'&&window.__zenithZapperCleanup){window.__zenithZapperCleanup();window.__zenithZapperCleanup=null;}};"
            "window.addEventListener('mousemove',mv,true);window.addEventListener('click',ck,true);window.addEventListener('keydown',ky,true);"
            "window.__zenithZapperCleanup=()=>{window.removeEventListener('mousemove',mv,true);window.removeEventListener('click',ck,true);window.removeEventListener('keydown',ky,true);ov.remove();};"
            "})();";
        b->GetMainFrame()->ExecuteJavaScript(script, b->GetMainFrame()->GetURL(), 0);
      }
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "setResponsivePreset") {
      responsive_preset_ = args.at("preset");
      if (args.contains("custom") && args["custom"].is_object()) {
        custom_width_ = args["custom"].value("width", 1280);
        custom_height_ = args["custom"].value("height", 800);
      }
      LayoutTabOverlay();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "setConfigValue") {
      const std::string k = args.at("key");
      store_->State()["config"][k] = args.at("value");
      store_->Save();
      if (k == "browser.adblock.enabled") {
        adblock_->SetEnabled(args["value"].get<bool>());
      } else if (k == "browser.adblock.spotifyRules") {
        adblock_->Initialize(store_->State()["config"].value("browser.adblock.enabled", true),
                             args["value"].get<bool>(),
                             store_->State()["customCosmeticRules"].get<std::vector<std::string>>(),
                             true);
      }
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "setShortcut") {
      store_->State()["shortcuts"][args.at("action").get<std::string>()] = args.at("accel");
      store_->Save();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "setBangs") {
      store_->State()["bangs"] = args.at("bangs");
      store_->Save();
      PushStateToShell();
      callback->Success("ok");
      return true;
    }
    if (method == "openDownloadFile") {
      OpenLocalFile(args.value("savePath", ""));
      callback->Success("ok");
      return true;
    }
    if (method == "windowControl") {
      const std::string cmd = args.at("cmd");
      if (window_) {
        if (cmd == "minimize") window_->Minimize();
        else if (cmd == "maximize") {
          if (window_->IsMaximized()) window_->Restore();
          else window_->Maximize();
        } else if (cmd == "close") {
          window_->Close();
        }
      }
      callback->Success("ok");
      return true;
    }

    callback->Failure(-1, "Unknown method: " + method);
    return true;
  } catch (const std::exception& ex) {
    callback->Failure(-1, ex.what());
    return true;
  }
}

}  // namespace zenith
