#include "app_handler.hpp"

#include "include/cef_scheme.h"
#include "include/wrapper/cef_helpers.h"

#include "scheme_handler.hpp"

namespace zenith {

ZenithApp::ZenithApp(std::filesystem::path ui_dir, std::filesystem::path resources_dir)
    : ui_dir_(std::move(ui_dir)), resources_dir_(std::move(resources_dir)) {}

void ZenithApp::OnRegisterCustomSchemes(CefRawPtr<CefSchemeRegistrar> registrar) {
  registrar->AddCustomScheme(
      "zenith",
      CEF_SCHEME_OPTION_STANDARD | CEF_SCHEME_OPTION_SECURE |
          CEF_SCHEME_OPTION_CORS_ENABLED | CEF_SCHEME_OPTION_FETCH_ENABLED);
}

void ZenithApp::OnBeforeCommandLineProcessing(const CefString& /*process_type*/,
                                              CefRefPtr<CefCommandLine> command_line) {
  command_line->AppendSwitch("enable-transparent-visuals");
  command_line->AppendSwitch("enable-smooth-scrolling");
  command_line->AppendSwitchWithValue(
      "enable-features", "TouchpadOverscrollHistoryNavigation,OverlayScrollbar");
}

void ZenithApp::OnContextInitialized() {
  CEF_REQUIRE_UI_THREAD();

  CefRegisterSchemeHandlerFactory(
      "zenith", "shell", new ZenithSchemeHandlerFactory(ui_dir_));
  CefRegisterSchemeHandlerFactory(
      "zenith", "pdf", new ZenithSchemeHandlerFactory(ui_dir_));

  auto data_dir = GetUserDataDir();
  auto store = std::make_shared<StateStore>(data_dir);
  auto adblock = std::make_shared<AdblockBridge>(data_dir, resources_dir_);

  const auto& cfg = store->State()["config"];
  adblock->Initialize(
      cfg.value("browser.adblock.enabled", true),
      cfg.value("browser.adblock.spotifyRules", true),
      store->State()["customCosmeticRules"].get<std::vector<std::string>>(),
      false);

  controller_ = new BrowserController(store, adblock, ui_dir_);
  controller_->InitializeWindow();
}

void ZenithApp::OnWebKitInitialized() {
  CefMessageRouterConfig config;
  render_router_ = CefMessageRouterRendererSide::Create(config);
}

void ZenithApp::OnContextCreated(CefRefPtr<CefBrowser> browser,
                                 CefRefPtr<CefFrame> frame,
                                 CefRefPtr<CefV8Context> context) {
  if (render_router_) {
    render_router_->OnContextCreated(browser, frame, context);
  }
}

void ZenithApp::OnContextReleased(CefRefPtr<CefBrowser> browser,
                                  CefRefPtr<CefFrame> frame,
                                  CefRefPtr<CefV8Context> context) {
  if (render_router_) {
    render_router_->OnContextReleased(browser, frame, context);
  }
}

bool ZenithApp::OnProcessMessageReceived(CefRefPtr<CefBrowser> browser,
                                         CefRefPtr<CefFrame> frame,
                                         CefProcessId source_process,
                                         CefRefPtr<CefProcessMessage> message) {
  if (render_router_) {
    return render_router_->OnProcessMessageReceived(browser, frame, source_process, message);
  }
  return false;
}

}  // namespace zenith
