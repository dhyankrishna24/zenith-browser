#include "scheme_handler.hpp"

#include <algorithm>
#include <fstream>
#include <vector>

#include "include/wrapper/cef_stream_resource_handler.h"

namespace zenith {

namespace {

std::string GuessMimeType(const std::filesystem::path& path) {
  auto ext = path.extension().string();
  std::transform(ext.begin(), ext.end(), ext.begin(), ::tolower);
  if (ext == ".html") return "text/html";
  if (ext == ".js" || ext == ".mjs") return "application/javascript";
  if (ext == ".css") return "text/css";
  if (ext == ".json") return "application/json";
  if (ext == ".svg") return "image/svg+xml";
  if (ext == ".png") return "image/png";
  if (ext == ".wasm") return "application/wasm";
  if (ext == ".woff2") return "font/woff2";
  return "application/octet-stream";
}

}  // namespace

ZenithSchemeHandlerFactory::ZenithSchemeHandlerFactory(std::filesystem::path ui_dir)
    : ui_dir_(std::move(ui_dir)) {}

CefRefPtr<CefResourceHandler> ZenithSchemeHandlerFactory::Create(
    CefRefPtr<CefBrowser> /*browser*/,
    CefRefPtr<CefFrame> /*frame*/,
    const CefString& /*scheme_name*/,
    CefRefPtr<CefRequest> request) {
  const std::string raw_url = request->GetURL().ToString();
  // Format: zenith://shell/index.html or zenith://pdf/pdf.html?file=...
  std::string path_part = raw_url;
  const auto scheme_end = path_part.find("://");
  if (scheme_end != std::string::npos) {
    path_part = path_part.substr(scheme_end + 3);
  }
  const auto query_pos = path_part.find('?');
  if (query_pos != std::string::npos) {
    path_part = path_part.substr(0, query_pos);
  }

  // Strip host segment ("shell/" or "pdf/")
  std::string rel_path = "index.html";
  const auto slash_pos = path_part.find('/');
  if (slash_pos != std::string::npos && slash_pos + 1 < path_part.size()) {
    rel_path = path_part.substr(slash_pos + 1);
  } else if (path_part == "pdf") {
    rel_path = "pdf.html";
  }

  const auto base = std::filesystem::weakly_canonical(ui_dir_);
  const auto target = std::filesystem::weakly_canonical(base / rel_path);

  // Prevent path traversal outside ui_dir_
  const auto base_str = base.string();
  const auto target_str = target.string();
  if (target_str.rfind(base_str, 0) != 0 || !std::filesystem::is_regular_file(target)) {
    return nullptr;
  }

  std::ifstream in(target, std::ios::binary | std::ios::ate);
  if (!in.is_open()) return nullptr;
  const auto size = static_cast<size_t>(in.tellg());
  in.seekg(0, std::ios::beg);
  std::vector<uint8_t> data(size);
  if (size > 0 && !in.read(reinterpret_cast<char*>(data.data()), size)) {
    return nullptr;
  }

  CefRefPtr<CefStreamReader> stream =
      CefStreamReader::CreateForData(data.data(), data.size());
  return new CefStreamResourceHandler(GuessMimeType(target), stream);
}

}  // namespace zenith
