#pragma once

#include <filesystem>
#include <map>
#include <memory>
#include <string>
#include <vector>

#include "include/cef_client.h"
#include "include/views/cef_browser_view.h"
#include "include/views/cef_overlay_controller.h"
#include "include/views/cef_panel.h"
#include "include/views/cef_window.h"
#include "include/views/cef_window_delegate.h"
#include "include/wrapper/cef_message_router.h"

#include "adblock_bridge.hpp"
#include "state_store.hpp"

namespace zenith {

class BrowserController : public CefMessageRouterBrowserSide::Handler,
                          public CefBaseRefCounted {
 public:
  BrowserController(std::shared_ptr<StateStore> store,
                    std::shared_ptr<AdblockBridge> adblock,
                    std::filesystem::path ui_dir);

  void InitializeWindow();
  void Shutdown();

  // CefMessageRouterBrowserSide::Handler
  bool OnQuery(CefRefPtr<CefBrowser> browser,
               CefRefPtr<CefFrame> frame,
               int64_t query_id,
               const CefString& request,
               bool persistent,
               CefRefPtr<Callback> callback) override;

  // Lifecycle hooks from Shell & Tab clients
  void OnShellBrowserCreated(CefRefPtr<CefBrowser> browser);
  void OnTabBrowserCreated(const std::string& tab_id, CefRefPtr<CefBrowser> browser);
  void OnTabTitleChange(const std::string& tab_id, const std::string& title);
  void OnTabAddressChange(const std::string& tab_id, const std::string& url);
  void OnTabLoadingChange(const std::string& tab_id, bool is_loading, bool can_back, bool can_fwd);
  void OnTabFaviconChange(const std::string& tab_id, const std::string& icon_url);
  void OnTabFindResult(const std::string& tab_id, int count, int active_ordinal);
  void OnTabAudioChange(const std::string& tab_id, bool audible);
  void OnDraggableRegionsChanged(const std::vector<CefDraggableRegion>& regions);
  void OnWindowBoundsChanged();
  void OnPopupRequested(const std::string& url);
  void OnCustomZapRule(const std::string& rule);

  void RecordDownload(const nlohmann::json& dl_item);
  void UpdateDownload(const std::string& id, const nlohmann::json& patch);

  void CreateTab(const std::string& url,
                 const std::string& folder_id = "",
                 bool is_pinned = false);
  void SwitchTab(const std::string& tab_id);
  void CloseTab(const std::string& tab_id);
  void ReopenClosedTab();
  void NavigateTab(const std::string& url, const std::string& tab_id = "");
  void UnloadTab(const std::string& tab_id);
  void HibernateInactiveTabs();

  void LayoutTabOverlay();
  void PushStateToShell();

  CefRefPtr<CefMessageRouterBrowserSide> MessageRouter() const { return message_router_; }
  std::shared_ptr<AdblockBridge> Adblock() const { return adblock_; }
  bool SpotifyRulesEnabled() const;
  std::string PdfTheme() const;

 private:
  void WakeTab(const std::string& tab_id);
  void DestroyTabBrowser(const std::string& tab_id);
  void UpdateTabField(const std::string& tab_id, const nlohmann::json& patch);
  nlohmann::json BuildSnapshot() const;
  bool IsInternalUrl(const std::string& url) const;
  std::string ToLoadableUrl(const std::string& url) const;
  std::string NormalizePdfIfNeeded(const std::string& url) const;
  CefRefPtr<CefBrowser> GetActiveTabBrowser() const;
  void RunCustomFind(CefRefPtr<CefBrowser> browser, const nlohmann::json& opts, bool forward);

  std::shared_ptr<StateStore> store_;
  std::shared_ptr<AdblockBridge> adblock_;
  std::filesystem::path ui_dir_;

  CefRefPtr<CefWindow> window_;
  CefRefPtr<CefBrowserView> shell_view_;
  CefRefPtr<CefBrowser> shell_browser_;
  CefRefPtr<CefPanel> tab_panel_;
  CefRefPtr<CefOverlayController> tab_overlay_;
  CefRefPtr<CefMessageRouterBrowserSide> message_router_;

  struct LiveTab {
    CefRefPtr<CefBrowserView> view;
    CefRefPtr<CefBrowser> browser;
  };
  std::map<std::string, LiveTab> live_tabs_;
  std::vector<nlohmann::json> closed_tabs_;
  std::vector<nlohmann::json> downloads_;

  bool sidebar_collapsed_ = false;
  bool top_bar_collapsed_ = false;
  bool overlay_active_ = false;
  bool zapper_active_ = false;
  std::string responsive_preset_ = "desktop";
  int custom_width_ = 1280;
  int custom_height_ = 800;
  int sidebar_width_ = 256;
  int top_bar_height_ = 46;

  IMPLEMENT_REFCOUNTING(BrowserController);
};

}  // namespace zenith
