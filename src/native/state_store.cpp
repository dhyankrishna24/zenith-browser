#include "state_store.hpp"

#include <cstdlib>
#include <fstream>

namespace zenith {

std::filesystem::path GetUserDataDir() {
#if defined(_WIN32)
  if (const char* appdata = std::getenv("APPDATA")) {
    return std::filesystem::path(appdata) / "ZenithBrowser";
  }
  return std::filesystem::temp_directory_path() / "ZenithBrowser";
#elif defined(__APPLE__)
  if (const char* home = std::getenv("HOME")) {
    return std::filesystem::path(home) / "Library" / "Application Support" / "ZenithBrowser";
  }
  return std::filesystem::temp_directory_path() / "ZenithBrowser";
#else
  if (const char* xdg = std::getenv("XDG_CONFIG_HOME")) {
    return std::filesystem::path(xdg) / "zenith-browser";
  }
  if (const char* home = std::getenv("HOME")) {
    return std::filesystem::path(home) / ".config" / "zenith-browser";
  }
  return std::filesystem::temp_directory_path() / "zenith-browser";
#endif
}

nlohmann::json StateStore::DefaultState() {
  return {
      {"config",
       {{"browser.adblock.enabled", true},
        {"browser.adblock.spotifyRules", true},
        {"browser.ui.transparentBorders", true},
        {"browser.ui.spaceAccentGlow", true},
        {"browser.ui.sidebarWidth", 256},
        {"browser.ui.sidebarAutoCollapse", false},
        {"browser.ui.topBarAutoHide", false},
        {"browser.newtab.mode", "floating"},
        {"browser.search.defaultEngine", "https://duckduckgo.com/?q=%s"},
        {"browser.tabs.hoverPreview", true},
        {"browser.tabs.autoUnloadMinutes", 30},
        {"browser.pdf.theme", "dark"},
        {"browser.touch.enhancedTargets", false},
        {"browser.security.httpsOnly", true}}},
      {"shortcuts",
       {{"newTab", "Mod+T"},
        {"toggleCommandBar", "Mod+Space"},
        {"closeTab", "Mod+W"},
        {"reopenTab", "Mod+Shift+T"},
        {"toggleSidebar", "Mod+B"},
        {"toggleTopBar", "Mod+Shift+B"},
        {"focusUrl", "Mod+L"},
        {"findInPage", "Mod+F"},
        {"toggleZapper", "Mod+Shift+X"},
        {"toggleDevTools", "F12"},
        {"unloadTab", "Mod+Shift+U"},
        {"tabSearch", "Mod+Shift+A"},
        {"openDownloads", "Mod+J"},
        {"openConfig", "Mod+,"},
        {"reloadTab", "Mod+R"},
        {"toggleSplitView", "Mod+Shift+S"}}},
      {"bangs",
       {{{"bang", "@YouTube"},
         {"aliases", {"@yt", "@youtube"}},
         {"label", "Search YouTube"},
         {"urlTemplate", "https://www.youtube.com/results?search_query=%s"}},
        {{"bang", "@Wikipedia"},
         {"aliases", {"@wiki", "@wikipedia", "@w"}},
         {"label", "Search Wikipedia"},
         {"urlTemplate", "https://en.wikipedia.org/w/index.php?search=%s"}},
        {{"bang", "@GitHub"},
         {"aliases", {"@gh", "@github"}},
         {"label", "Search GitHub"},
         {"urlTemplate", "https://github.com/search?q=%s"}},
        {{"bang", "@MDN"},
         {"aliases", {"@mdn"}},
         {"label", "Search MDN Web Docs"},
         {"urlTemplate", "https://developer.mozilla.org/en-US/search?q=%s"}},
        {{"bang", "@Google"},
         {"aliases", {"@g", "@google"}},
         {"label", "Search Google"},
         {"urlTemplate", "https://www.google.com/search?q=%s"}}}},
      {"spaces",
       {{{"id", "space-personal"},
         {"name", "Personal"},
         {"color", "#8f7ef7"},
         {"icon", "compass"}},
        {{"id", "space-work"},
         {"name", "Work"},
         {"color", "#4ea8de"},
         {"icon", "briefcase"}},
        {{"id", "space-media"},
         {"name", "Media"},
         {"color", "#5dd39e"},
         {"icon", "music"}}}},
      {"activeSpaceId", "space-personal"},
      {"splitTabId", nullptr},
      {"folders",
       {{{"id", "folder-work"},
         {"name", "Workspace"},
         {"color", "#8f7ef7"},
         {"spaceId", "space-personal"},
         {"isCollapsed", false}}}},
      {"tabs", nlohmann::json::array()},
      {"activeTabId", nullptr},
      {"extensions", nlohmann::json::array()},
      {"customCosmeticRules", nlohmann::json::array()},
  };
}

StateStore::StateStore(std::filesystem::path data_dir)
    : data_dir_(std::move(data_dir)), file_path_(data_dir_ / "zenith-state.json") {
  state_ = DefaultState();
  std::ifstream in(file_path_);
  if (in.is_open()) {
    try {
      nlohmann::json loaded = nlohmann::json::parse(in);
      if (loaded.contains("config") && loaded["config"].is_object()) {
        for (auto& [k, v] : loaded["config"].items()) {
          state_["config"][k] = v;
        }
      }
      if (loaded.contains("shortcuts") && loaded["shortcuts"].is_object()) {
        for (auto& [k, v] : loaded["shortcuts"].items()) {
          state_["shortcuts"][k] = v;
        }
      }
      if (loaded.contains("bangs") && loaded["bangs"].is_array() && !loaded["bangs"].empty()) {
        state_["bangs"] = loaded["bangs"];
      }
      if (loaded.contains("spaces") && loaded["spaces"].is_array() && !loaded["spaces"].empty()) {
        state_["spaces"] = loaded["spaces"];
      }
      if (loaded.contains("activeSpaceId") && loaded["activeSpaceId"].is_string()) {
        state_["activeSpaceId"] = loaded["activeSpaceId"];
      }
      if (loaded.contains("folders") && loaded["folders"].is_array()) {
        state_["folders"] = loaded["folders"];
        for (auto& folder : state_["folders"]) {
          if (!folder.contains("spaceId")) folder["spaceId"] = "space-personal";
        }
      }
      if (loaded.contains("tabs") && loaded["tabs"].is_array()) {
        state_["tabs"] = loaded["tabs"];
        for (auto& tab : state_["tabs"]) {
          if (!tab.contains("spaceId")) tab["spaceId"] = "space-personal";
          tab["isUnloaded"] = true;
          tab["isLoading"] = false;
          tab["isAudible"] = false;
        }
      }
      if (loaded.contains("activeTabId")) {
        state_["activeTabId"] = loaded["activeTabId"];
      }
      if (loaded.contains("extensions") && loaded["extensions"].is_array()) {
        state_["extensions"] = loaded["extensions"];
      }
      if (loaded.contains("customCosmeticRules") && loaded["customCosmeticRules"].is_array()) {
        state_["customCosmeticRules"] = loaded["customCosmeticRules"];
      }
    } catch (...) {
      // Keep default state on parse failure
    }
  }
}

void StateStore::Save() const {
  std::error_code ec;
  std::filesystem::create_directories(data_dir_, ec);

  nlohmann::json copy = state_;
  if (copy.contains("tabs") && copy["tabs"].is_array()) {
    for (auto& tab : copy["tabs"]) {
      tab.erase("previewDataUrl");
    }
  }
  std::ofstream out(file_path_);
  if (out.is_open()) {
    out << copy.dump(2);
  }
}

}  // namespace zenith
