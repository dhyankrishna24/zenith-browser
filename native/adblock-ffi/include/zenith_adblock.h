#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct ZenithAdblockHandle ZenithAdblockHandle;

typedef struct ZenithNetworkResult {
  bool matched;
  bool important;
} ZenithNetworkResult;

typedef struct ZenithCosmeticResult {
  char* css;
  char* script;
} ZenithCosmeticResult;

typedef struct ZenithBytes {
  uint8_t* ptr;
  size_t len;
} ZenithBytes;

ZenithAdblockHandle* zenith_adblock_from_rules(const char* rules_utf8);
ZenithAdblockHandle* zenith_adblock_from_serialized(const uint8_t* data, size_t len);
ZenithBytes zenith_adblock_serialize(const ZenithAdblockHandle* handle);

ZenithNetworkResult zenith_adblock_check_network(
    const ZenithAdblockHandle* handle,
    const char* url,
    const char* source_url,
    const char* request_type);

ZenithCosmeticResult zenith_adblock_cosmetic_resources(
    const ZenithAdblockHandle* handle,
    const char* url);

void zenith_adblock_free_engine(ZenithAdblockHandle* handle);
void zenith_adblock_free_string(char* ptr);
void zenith_adblock_free_bytes(ZenithBytes bytes);

#ifdef __cplusplus
}
#endif
