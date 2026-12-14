#pragma once

#include <filesystem>
#include <memory>

#include "include/cef_app.h"
#include "include/wrapper/cef_message_router.h"

#include "adblock_bridge.hpp"
#include "browser_controller.hpp"
#include "state_store.hpp"

namespace zenith {

class ZenithApp : public CefApp,
                  public CefBrowserProcessHandler,
                  public CefRenderProcessHandler {
 public:
  ZenithApp(std::filesystem::path ui_dir, std::filesystem::path resources_dir);

  CefRefPtr<CefBrowserProcessHandler> GetBrowserProcessHandler() override { return this; }
  CefRefPtr<CefRenderProcessHandler> GetRenderProcessHandler() override { return this; }

  void OnRegisterCustomSchemes(CefRawPtr<CefSchemeRegistrar> registrar) override;

  void OnBeforeCommandLineProcessing(const CefString& process_type,
                                     CefRefPtr<CefCommandLine> command_line) override;

  void OnContextInitialized() override;

  // CefRenderProcessHandler
  void OnWebKitInitialized() override;
  void OnContextCreated(CefRefPtr<CefBrowser> browser,
                        CefRefPtr<CefFrame> frame,
                        CefRefPtr<CefV8Context> context) override;
  void OnContextReleased(CefRefPtr<CefBrowser> browser,
                         CefRefPtr<CefFrame> frame,
                         CefRefPtr<CefV8Context> context) override;
  bool OnProcessMessageReceived(CefRefPtr<CefBrowser> browser,
                                CefRefPtr<CefFrame> frame,
                                CefProcessId source_process,
                                CefRefPtr<CefProcessMessage> message) override;

 private:
  std::filesystem::path ui_dir_;
  std::filesystem::path resources_dir_;
  CefRefPtr<CefMessageRouterRendererSide> render_router_;
  CefRefPtr<BrowserController> controller_;

  IMPLEMENT_REFCOUNTING(ZenithApp);
};

}  // namespace zenith
