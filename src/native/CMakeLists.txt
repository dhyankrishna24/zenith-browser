cmake_minimum_required(VERSION 3.21)
project(zenith_browser C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT DEFINED CEF_ROOT)
  message(FATAL_ERROR "CEF_ROOT must be set to the extracted CEF binary distribution path.")
endif()

if(NOT DEFINED ZENITH_ADBLOCK_LIB)
  message(FATAL_ERROR "ZENITH_ADBLOCK_LIB must point to compiled libzenith_adblock.a / zenith_adblock.lib.")
endif()

file(TO_CMAKE_PATH "${CEF_ROOT}" CEF_ROOT)
file(TO_CMAKE_PATH "${ZENITH_ADBLOCK_LIB}" ZENITH_ADBLOCK_LIB)

set(USE_SANDBOX OFF CACHE BOOL "Disable CEF Windows sandbox for portable CI builds" FORCE)
set(CEF_RUNTIME_LIBRARY_FLAG "/MD" CACHE STRING "Match Rust MSVC dynamic CRT (/MD)" FORCE)

set(CMAKE_MODULE_PATH ${CMAKE_MODULE_PATH} "${CEF_ROOT}/cmake")
find_package(CEF REQUIRED)
include(cef_variables)

# Build CEF C++ wrapper
add_subdirectory(${CEF_LIBCEF_DLL_WRAPPER_PATH} libcef_dll_wrapper)

# Header-only JSON library (single-include archive with include/nlohmann/json.hpp)
include(FetchContent)
FetchContent_Declare(
  nlohmann_json
  URL https://github.com/nlohmann/json/releases/download/v3.11.3/include.zip
)
FetchContent_MakeAvailable(nlohmann_json)

set(ZENITH_SOURCES
  adblock_bridge.cpp
  adblock_bridge.hpp
  app_handler.cpp
  app_handler.hpp
  browser_controller.cpp
  browser_controller.hpp
  main.cpp
  scheme_handler.cpp
  scheme_handler.hpp
  state_store.cpp
  state_store.hpp
)

if(OS_LINUX)
  ADD_LOGICAL_TARGET("libcef_lib" "${CEF_LIB_DEBUG}" "${CEF_LIB_RELEASE}")
  add_executable(zenith ${ZENITH_SOURCES})
  SET_EXECUTABLE_TARGET_PROPERTIES(zenith)
  target_compile_options(zenith PRIVATE -fexceptions)
  target_include_directories(zenith PRIVATE
    ${CEF_ROOT}
    ${CMAKE_CURRENT_SOURCE_DIR}/../../native/adblock-ffi/include
    ${nlohmann_json_SOURCE_DIR}/include
  )
  target_link_libraries(zenith PRIVATE
    libcef_lib
    libcef_dll_wrapper
    "${ZENITH_ADBLOCK_LIB}"
    ${CEF_STANDARD_LIBS}
    dl pthread m
  )
  set_target_properties(zenith PROPERTIES
    BUILD_RPATH "$ORIGIN"
    INSTALL_RPATH "$ORIGIN"
  )
  set(ZENITH_OUT_DIR "${CMAKE_BINARY_DIR}/$<CONFIG>")
  if(NOT CMAKE_CONFIGURATION_TYPES)
    set(ZENITH_OUT_DIR "${CMAKE_CURRENT_BINARY_DIR}")
  endif()
  COPY_FILES(zenith "${CEF_BINARY_FILES}" "${CEF_BINARY_DIR}" "${ZENITH_OUT_DIR}")
  COPY_FILES(zenith "${CEF_RESOURCE_FILES}" "${CEF_RESOURCE_DIR}" "${ZENITH_OUT_DIR}")

elseif(OS_WINDOWS)
  ADD_LOGICAL_TARGET("libcef_lib" "${CEF_LIB_DEBUG}" "${CEF_LIB_RELEASE}")
  add_executable(zenith WIN32 ${ZENITH_SOURCES})
  SET_EXECUTABLE_TARGET_PROPERTIES(zenith)
  target_include_directories(zenith PRIVATE
    ${CEF_ROOT}
    ${CMAKE_CURRENT_SOURCE_DIR}/../../native/adblock-ffi/include
    ${nlohmann_json_SOURCE_DIR}/include
  )
  target_link_libraries(zenith PRIVATE
    libcef_lib
    libcef_dll_wrapper
    "${ZENITH_ADBLOCK_LIB}"
    ${CEF_STANDARD_LIBS}
    ws2_32 userenv bcrypt ntdll advapi32 shell32 synchronization
  )
  set(ZENITH_OUT_DIR "${CMAKE_CURRENT_BINARY_DIR}/$<CONFIG>")
  if(NOT CMAKE_CONFIGURATION_TYPES)
    set(ZENITH_OUT_DIR "${CMAKE_CURRENT_BINARY_DIR}")
  endif()
  COPY_FILES(zenith "${CEF_BINARY_FILES}" "${CEF_BINARY_DIR}" "${ZENITH_OUT_DIR}")
  COPY_FILES(zenith "${CEF_RESOURCE_FILES}" "${CEF_RESOURCE_DIR}" "${ZENITH_OUT_DIR}")

elseif(OS_MACOSX)
  add_executable(zenith MACOSX_BUNDLE ${ZENITH_SOURCES})
  SET_EXECUTABLE_TARGET_PROPERTIES(zenith)
  set_target_properties(zenith PROPERTIES
    MACOSX_BUNDLE_INFO_PLIST "${CMAKE_CURRENT_SOURCE_DIR}/mac/Info.plist.in"
    OUTPUT_NAME "Zenith"
  )
  target_include_directories(zenith PRIVATE
    ${CEF_ROOT}
    ${CMAKE_CURRENT_SOURCE_DIR}/../../native/adblock-ffi/include
    ${nlohmann_json_SOURCE_DIR}/include
  )
  target_link_libraries(zenith PRIVATE
    libcef_dll_wrapper
    "${ZENITH_ADBLOCK_LIB}"
    ${CEF_STANDARD_LIBS}
    "-framework Cocoa"
    "-framework Security"
    "-framework CoreFoundation"
  )

  # Build CEF helper apps required by macOS multi-process bundle layout
  foreach(_suffix_list ${CEF_HELPER_APP_SUFFIXES})
    string(REPLACE ":" ";" _suffix_list ${_suffix_list})
    list(GET _suffix_list 0 _name_suffix)
    list(GET _suffix_list 1 _target_suffix)
    list(GET _suffix_list 2 _plist_suffix)

    set(_helper_target "zenith_Helper${_target_suffix}")
    set(_helper_output_name "Zenith Helper${_name_suffix}")

    add_executable(${_helper_target} MACOSX_BUNDLE ${ZENITH_SOURCES})
    SET_EXECUTABLE_TARGET_PROPERTIES(${_helper_target})
    set_target_properties(${_helper_target} PROPERTIES
      MACOSX_BUNDLE_INFO_PLIST "${CMAKE_CURRENT_SOURCE_DIR}/mac/helper-Info.plist.in"
      OUTPUT_NAME "${_helper_output_name}"
    )
    target_include_directories(${_helper_target} PRIVATE
      ${CEF_ROOT}
      ${CMAKE_CURRENT_SOURCE_DIR}/../../native/adblock-ffi/include
      ${nlohmann_json_SOURCE_DIR}
    )
    target_link_libraries(${_helper_target} PRIVATE
      libcef_dll_wrapper
      "${ZENITH_ADBLOCK_LIB}"
      ${CEF_STANDARD_LIBS}
      "-framework Cocoa"
      "-framework Security"
      "-framework CoreFoundation"
    )
    add_dependencies(zenith ${_helper_target})

    add_custom_command(TARGET zenith POST_BUILD
      COMMAND ${CMAKE_COMMAND} -E copy_directory
        "$<TARGET_BUNDLE_DIR:${_helper_target}>"
        "$<TARGET_BUNDLE_DIR:zenith>/Contents/Frameworks/${_helper_output_name}.app"
    )
  endforeach()

  add_custom_command(TARGET zenith POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_directory
      "${CEF_BINARY_DIR}/Chromium Embedded Framework.framework"
      "$<TARGET_BUNDLE_DIR:zenith>/Contents/Frameworks/Chromium Embedded Framework.framework"
  )
endif()
