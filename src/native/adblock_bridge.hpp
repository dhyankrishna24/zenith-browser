#pragma once

#include <atomic>
#include <filesystem>
#include <mutex>
#include <string>
#include <vector>

#include "zenith_adblock.h"

namespace zenith {

struct CosmeticPayload {
  std::string css;
  std::string script;
};

class AdblockBridge {
 public:
  AdblockBridge(std::filesystem::path data_dir, std::filesystem::path resources_dir);
  ~AdblockBridge();

  AdblockBridge(const AdblockBridge&) = delete;
  AdblockBridge& operator=(const AdblockBridge&) = delete;

  void Initialize(bool enabled,
                  bool spotify_rules,
                  const std::vector<std::string>& custom_rules,
                  bool force_rebuild = false);

  void SetEnabled(bool enabled) { enabled_.store(enabled); }
  bool IsEnabled() const { return enabled_.load(); }
  uint64_t TotalBlocked() const { return blocked_count_.load(); }

  bool ShouldBlock(const std::string& url,
                   const std::string& source_url,
                   const std::string& resource_type);

  CosmeticPayload GetCosmetic(const std::string& url) const;

 private:
  std::string CollectRules(bool spotify_rules,
                           const std::vector<std::string>& custom_rules) const;

  std::filesystem::path data_dir_;
  std::filesystem::path resources_dir_;
  mutable std::mutex mutex_;
  ZenithAdblockHandle* handle_ = nullptr;
  std::atomic<bool> enabled_{true};
  std::atomic<bool> spotify_rules_{true};
  std::atomic<uint64_t> blocked_count_{0};
};

}  // namespace zenith
