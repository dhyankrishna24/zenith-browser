#include "adblock_bridge.hpp"

#include <fstream>
#include <sstream>

namespace zenith {

namespace {

std::string ReadTextFile(const std::filesystem::path& path) {
  std::ifstream in(path, std::ios::binary);
  if (!in.is_open()) return {};
  std::ostringstream ss;
  ss << in.rdbuf();
  return ss.str();
}

}  // namespace

AdblockBridge::AdblockBridge(std::filesystem::path data_dir,
                             std::filesystem::path resources_dir)
    : data_dir_(std::move(data_dir)), resources_dir_(std::move(resources_dir)) {}

AdblockBridge::~AdblockBridge() {
  std::lock_guard<std::mutex> lock(mutex_);
  if (handle_) {
    zenith_adblock_free_engine(handle_);
    handle_ = nullptr;
  }
}

void AdblockBridge::Initialize(bool enabled,
                               bool spotify_rules,
                               const std::vector<std::string>& custom_rules,
                               bool force_rebuild) {
  enabled_.store(enabled);
  spotify_rules_.store(spotify_rules);

  const auto cache_path = data_dir_ / "adblock-engine.dat";
  std::lock_guard<std::mutex> lock(mutex_);
  if (handle_) {
    zenith_adblock_free_engine(handle_);
    handle_ = nullptr;
  }

  if (!force_rebuild && std::filesystem::exists(cache_path)) {
    std::ifstream in(cache_path, std::ios::binary | std::ios::ate);
    if (in.is_open()) {
      const auto size = static_cast<size_t>(in.tellg());
      in.seekg(0, std::ios::beg);
      std::vector<uint8_t> buf(size);
      if (size > 0 && in.read(reinterpret_cast<char*>(buf.data()), size)) {
        handle_ = zenith_adblock_from_serialized(buf.data(), buf.size());
        if (handle_) return;
      }
    }
  }

  const std::string rules = CollectRules(spotify_rules, custom_rules);
  handle_ = zenith_adblock_from_rules(rules.c_str());

  if (handle_) {
    std::error_code ec;
    std::filesystem::create_directories(data_dir_, ec);
    const ZenithBytes serialized = zenith_adblock_serialize(handle_);
    if (serialized.ptr && serialized.len > 0) {
      std::ofstream out(cache_path, std::ios::binary);
      if (out.is_open()) {
        out.write(reinterpret_cast<const char*>(serialized.ptr),
                  static_cast<std::streamsize>(serialized.len));
      }
      zenith_adblock_free_bytes(serialized);
    }
  }
}

bool AdblockBridge::ShouldBlock(const std::string& url,
                                const std::string& source_url,
                                const std::string& resource_type) {
  if (!enabled_.load()) return false;
  if (url.rfind("zenith://", 0) == 0 ||
      url.rfind("http://localhost", 0) == 0 ||
      url.rfind("http://127.0.0.1", 0) == 0) {
    return false;
  }

  std::lock_guard<std::mutex> lock(mutex_);
  if (!handle_) return false;
  const ZenithNetworkResult res = zenith_adblock_check_network(
      handle_, url.c_str(), source_url.c_str(), resource_type.c_str());
  if (res.matched) {
    blocked_count_.fetch_add(1);
    return true;
  }
  return false;
}

CosmeticPayload AdblockBridge::GetCosmetic(const std::string& url) const {
  CosmeticPayload payload;
  if (!enabled_.load()) return payload;
  if (url.rfind("http://", 0) != 0 && url.rfind("https://", 0) != 0) {
    return payload;
  }

  std::lock_guard<std::mutex> lock(mutex_);
  if (!handle_) return payload;
  ZenithCosmeticResult raw = zenith_adblock_cosmetic_resources(handle_, url.c_str());
  if (raw.css) {
    payload.css = raw.css;
    zenith_adblock_free_string(raw.css);
  }
  if (raw.script) {
    payload.script = raw.script;
    zenith_adblock_free_string(raw.script);
  }
  return payload;
}

std::string AdblockBridge::CollectRules(
    bool spotify_rules,
    const std::vector<std::string>& custom_rules) const {
  std::ostringstream combined;
  const auto filters_dir = resources_dir_ / "filters";

  const std::string defaults = ReadTextFile(filters_dir / "spotify-and-defaults.txt");
  if (!defaults.empty()) {
    std::istringstream lines(defaults);
    std::string line;
    while (std::getline(lines, line)) {
      if (!spotify_rules && line.find("spotify.com") != std::string::npos) {
        continue;
      }
      combined << line << '\n';
    }
  }

  const auto downloaded_dir = filters_dir / "downloaded";
  std::error_code ec;
  if (std::filesystem::exists(downloaded_dir, ec)) {
    for (const auto& entry : std::filesystem::directory_iterator(downloaded_dir, ec)) {
      if (entry.path().extension() == ".txt") {
        combined << ReadTextFile(entry.path()) << '\n';
      }
    }
  }

  for (const auto& rule : custom_rules) {
    combined << rule << '\n';
  }
  return combined.str();
}

}  // namespace zenith
