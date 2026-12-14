#pragma once

#include <filesystem>
#include <string>
#include <vector>

#include <nlohmann/json.hpp>

namespace zenith {

class StateStore {
 public:
  explicit StateStore(std::filesystem::path data_dir);

  nlohmann::json& State() { return state_; }
  const nlohmann::json& State() const { return state_; }

  void Save() const;
  std::filesystem::path DataDir() const { return data_dir_; }

  static nlohmann::json DefaultState();

 private:
  std::filesystem::path data_dir_;
  std::filesystem::path file_path_;
  nlohmann::json state_;
};

std::filesystem::path GetUserDataDir();

}  // namespace zenith
