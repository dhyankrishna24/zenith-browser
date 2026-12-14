#pragma once

#include <filesystem>
#include <string>

#include "include/cef_scheme.h"

namespace zenith {

class ZenithSchemeHandlerFactory : public CefSchemeHandlerFactory {
 public:
  explicit ZenithSchemeHandlerFactory(std::filesystem::path ui_dir);

  CefRefPtr<CefResourceHandler> Create(CefRefPtr<CefBrowser> browser,
                                       CefRefPtr<CefFrame> frame,
                                       const CefString& scheme_name,
                                       CefRefPtr<CefRequest> request) override;

 private:
  std::filesystem::path ui_dir_;
  IMPLEMENT_REFCOUNTING(ZenithSchemeHandlerFactory);
};

}  // namespace zenith
