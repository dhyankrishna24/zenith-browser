#include <filesystem>
#include <string>

#include "include/cef_app.h"
#include "include/cef_command_line.h"

#if defined(__APPLE__)
#include "include/wrapper/cef_library_loader.h"
#include <mach-o/dyld.h>
#elif defined(_WIN32)
#include <windows.h>
#else
#include <unistd.h>
#endif

#include "app_handler.hpp"
#include "state_store.hpp"

namespace {

std::filesystem::path GetExecutableDir() {
#if defined(_WIN32)
  wchar_t buf[MAX_PATH];
  DWORD len = GetModuleFileNameW(nullptr, buf, MAX_PATH);
  return std::filesystem::path(std::wstring(buf, len)).parent_path();
#elif defined(__APPLE__)
  char buf[4096];
  uint32_t size = sizeof(buf);
  if (_NSGetExecutablePath(buf, &size) == 0) {
    return std::filesystem::weakly_canonical(buf).parent_path();
  }
  return std::filesystem::current_path();
#else
  char buf[4096];
  ssize_t len = readlink("/proc/self/exe", buf, sizeof(buf) - 1);
  if (len > 0) {
    buf[len] = '\0';
    return std::filesystem::path(buf).parent_path();
  }
  return std::filesystem::current_path();
#endif
}

std::pair<std::filesystem::path, std::filesystem::path> ResolveAssetDirs() {
  const auto exe_dir = GetExecutableDir();
#if defined(__APPLE__)
  const auto res_root = exe_dir.parent_path() / "Resources";
  if (std::filesystem::exists(res_root / "ui")) {
    return {res_root / "ui", res_root / "resources"};
  }
#endif
  if (std::filesystem::exists(exe_dir / "ui")) {
    return {exe_dir / "ui", exe_dir / "resources"};
  }
  return {std::filesystem::current_path() / "dist" / "ui",
          std::filesystem::current_path() / "resources"};
}

int RunZenith(const CefMainArgs& main_args) {
  auto [ui_dir, resources_dir] = ResolveAssetDirs();
  CefRefPtr<zenith::ZenithApp> app(new zenith::ZenithApp(ui_dir, resources_dir));

  const int exit_code = CefExecuteProcess(main_args, app, nullptr);
  if (exit_code >= 0) {
    return exit_code;
  }

  CefSettings settings;
  settings.no_sandbox = true;
  settings.multi_threaded_message_loop = false;
  CefString(&settings.root_cache_path)
      .FromString((zenith::GetUserDataDir() / "cef-cache").string());

  if (!CefInitialize(main_args, settings, app, nullptr)) {
    return 1;
  }

  CefRunMessageLoop();
  CefShutdown();
  return 0;
}

}  // namespace

#if defined(_WIN32)
int APIENTRY wWinMain(HINSTANCE hInstance,
                      HINSTANCE /*hPrevInstance*/,
                      LPTSTR /*lpCmdLine*/,
                      int /*nCmdShow*/) {
  CefMainArgs main_args(hInstance);
  return RunZenith(main_args);
}
#else
int main(int argc, char* argv[]) {
#if defined(__APPLE__)
  CefScopedLibraryLoader library_loader;
  if (!library_loader.LoadInMain()) {
    return 1;
  }
#endif
  CefMainArgs main_args(argc, argv);
  return RunZenith(main_args);
}
#endif
