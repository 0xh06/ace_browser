#include "catch.hpp"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <string>
#include <string_view>
#include <vector>
#include <filesystem>
#include <fstream>
#include <cwctype>
#include <algorithm>

namespace fs = std::filesystem;

namespace {

struct ThemeTokens {
    COLORREF bgBase = 0;
    COLORREF bgSurface = 0;
    COLORREF bgElevated = 0;
    COLORREF textPrimary = 0;
    COLORREF textSecondary = 0;
    COLORREF accent = 0;
};

struct ThemePalette {
    const wchar_t* name;
    bool isDarkWindow;
    ThemeTokens tokens;
};

enum class TabPosition {
    Top,
    Left
};

struct ThemeConfig {
    std::wstring name = L"dark";
    bool isDarkWindow = true;
    TabPosition tabPosition = TabPosition::Top;
    bool compactMode = false;
    bool showBookmarksBar = true;
    bool showAdBlockBadge = true;
    int sidebarWidth = 210;
    std::wstring fontName = L"Segoe UI";
    int fontSize = 14;
    ThemeTokens colors;
};

static std::vector<ThemePalette> kThemePalettes = {
    {L"dark", true, {0x181818, 0x1E1E1E, 0x252526, 0xE0E0E0, 0x969696, 0x007ACC}},
    {L"light", false, {0xFFFFFF, 0xF3F3F3, 0xE8E8E8, 0x1E1E1E, 0x686868, 0x007ACC}},
    {L"nord", true, {0x2E3440, 0x3B4252, 0x434C5E, 0xECEFF4, 0xD8DEE9, 0x88C0D0}},
    {L"dracula", true, {0x282A36, 0x44475A, 0x6272A4, 0xF8F8F2, 0x6272A4, 0xBD93F9}},
    {L"tokyo-night", true, {0x1A1B26, 0x24283B, 0x414868, 0xA9B1D6, 0x565F89, 0x7AA2F7}},
};

static std::wstring ToLower(std::wstring s) {
    std::transform(s.begin(), s.end(), s.begin(),
                   [](wchar_t c) { return static_cast<wchar_t>(std::towlower(c)); });
    return s;
}

static bool ParseColor(const std::wstring& hex, COLORREF& out) {
    if (hex.size() != 7 || hex[0] != L'#') return false;
    unsigned int r = 0, g = 0, b = 0;
    if (swscanf_s(hex.c_str() + 1, L"%02x%02x%02x", &r, &g, &b) == 3) {
        out = RGB(r, g, b);
        return true;
    }
    return false;
}

static ThemeConfig MakePreset(const std::wstring& name) {
    ThemeConfig c;
    std::wstring lower = ToLower(name);
    if (lower == L"minuit") lower = L"dark";
    if (lower == L"oled") lower = L"midnight";
    for (const ThemePalette& palette : kThemePalettes) {
        if (lower == palette.name) {
            c.name = std::wstring(palette.name);
            c.isDarkWindow = palette.isDarkWindow;
            c.colors = palette.tokens;
            return c;
        }
    }
    c.name = L"dark";
    c.isDarkWindow = kThemePalettes.front().isDarkWindow;
    c.colors = kThemePalettes.front().tokens;
    return c;
}

class TestThemeManager {
public:
    explicit TestThemeManager(const std::wstring& dataDir) : dataDir_(dataDir) {
        configPath_ = (std::filesystem::path(dataDir) / "theme.ini").wstring();
        Load();
    }

    const ThemeConfig& Current() const noexcept { return config_; }
    ThemeConfig& Current() noexcept { return config_; }
    const std::wstring& ConfigPath() const noexcept { return configPath_; }

    void ApplyPreset(const std::wstring& presetName) {
        TabPosition prevPos = config_.tabPosition;
        bool prevCompact = config_.compactMode;
        bool prevBookmarks = config_.showBookmarksBar;
        bool prevAdBlock = config_.showAdBlockBadge;
        int prevSidebar = config_.sidebarWidth;
        std::wstring prevFont = config_.fontName;
        int prevFontSize = config_.fontSize;

        config_ = MakePreset(presetName);
        config_.tabPosition = prevPos;
        config_.compactMode = prevCompact;
        config_.showBookmarksBar = prevBookmarks;
        config_.showAdBlockBadge = prevAdBlock;
        config_.sidebarWidth = prevSidebar;
        config_.fontName = prevFont;
        config_.fontSize = prevFontSize;
        Save();
    }

    void ToggleTabPosition() {
        config_.tabPosition = (config_.tabPosition == TabPosition::Top) ? TabPosition::Left : TabPosition::Top;
        Save();
    }

    void ToggleCompactMode() {
        config_.compactMode = !config_.compactMode;
        Save();
    }

    void ToggleBookmarksBar() {
        config_.showBookmarksBar = !config_.showBookmarksBar;
        Save();
    }

    void SetShowBookmarksBar(bool show) {
        config_.showBookmarksBar = show;
        Save();
    }

    void SetShowAdBlockBadge(bool show) {
        config_.showAdBlockBadge = show;
        Save();
    }

    void Reload() {
        Load();
    }

public:
    void Save() const {
        std::wofstream out(configPath_, std::ios::trunc);
        if (!out) return;
        out << L"preset=" << config_.name << L"\n";
        out << L"tab_position=" << (config_.tabPosition == TabPosition::Left ? L"left" : L"top") << L"\n";
        out << L"compact=" << (config_.compactMode ? L"1" : L"0") << L"\n";
        out << L"bookmarks_bar=" << (config_.showBookmarksBar ? L"1" : L"0") << L"\n";
        out << L"show_adblock=" << (config_.showAdBlockBadge ? L"1" : L"0") << L"\n";
        out << L"sidebar_width=" << config_.sidebarWidth << L"\n";
        out << L"font_name=" << config_.fontName << L"\n";
        out << L"font_size=" << config_.fontSize << L"\n";
        out << L"dark_window=" << (config_.isDarkWindow ? L"1" : L"0") << L"\n";
    }

    void Load() {
        std::wifstream in(configPath_);
        if (!in) {
            Save();
            return;
        }
        std::wstring line;
        while (std::getline(in, line)) {
            auto eq = line.find(L'=');
            if (eq == std::wstring::npos) continue;
            std::wstring key = ToLower(line.substr(0, eq));
            std::wstring val = line.substr(eq + 1);
            if (key == L"preset") {
                config_ = MakePreset(val);
            } else if (key == L"tab_position") {
                config_.tabPosition = (ToLower(val) == L"left") ? TabPosition::Left : TabPosition::Top;
            } else if (key == L"compact") {
                config_.compactMode = (val == L"1" || ToLower(val) == L"true");
            } else if (key == L"bookmarks_bar") {
                config_.showBookmarksBar = (val == L"1" || ToLower(val) == L"true");
            } else if (key == L"show_adblock") {
                config_.showAdBlockBadge = (val == L"1" || ToLower(val) == L"true");
            } else if (key == L"sidebar_width") {
                int w = _wtoi(val.c_str());
                if (w >= 140 && w <= 400) config_.sidebarWidth = w;
            } else if (key == L"font_name" && !val.empty()) {
                config_.fontName = val;
            } else if (key == L"font_size") {
                int sz = _wtoi(val.c_str());
                if (sz >= 10 && sz <= 24) config_.fontSize = sz;
            } else if (key == L"dark_window") {
                config_.isDarkWindow = (val == L"1" || ToLower(val) == L"true");
            } else if (key == L"bg") ParseColor(val, config_.colors.bgBase);
            else if (key == L"toolbar") ParseColor(val, config_.colors.bgSurface);
            else if (key == L"tab_active") ParseColor(val, config_.colors.bgSurface);
            else if (key == L"tab_inactive") ParseColor(val, config_.colors.bgBase);
            else if (key == L"tab_hover") ParseColor(val, config_.colors.bgElevated);
            else if (key == L"edit_bg") ParseColor(val, config_.colors.bgElevated);
            else if (key == L"text") ParseColor(val, config_.colors.textPrimary);
            else if (key == L"muted") ParseColor(val, config_.colors.textSecondary);
            else if (key == L"accent") ParseColor(val, config_.colors.accent);
        }
    }

    std::wstring dataDir_;
    std::wstring configPath_;
    ThemeConfig config_;
};

} // namespace

TEST_CASE("Theme - Presets available", "[Theme][Presets]") {
    SECTION("All 5 presets exist") {
        REQUIRE(kThemePalettes.size() == 5);
        std::vector<std::wstring> names = {L"dark", L"light", L"nord", L"dracula", L"tokyo-night"};
        for (const auto& name : names) {
            bool found = false;
            for (const auto& p : kThemePalettes) {
                if (p.name == name) { found = true; break; }
            }
            REQUIRE(found);
        }
    }

    SECTION("Dark preset is dark window") {
        auto cfg = MakePreset(L"dark");
        REQUIRE(cfg.isDarkWindow == true);
        REQUIRE(cfg.name == L"dark");
    }

    SECTION("Light preset is light window") {
        auto cfg = MakePreset(L"light");
        REQUIRE(cfg.isDarkWindow == false);
        REQUIRE(cfg.name == L"light");
    }

    SECTION("Nord preset") {
        auto cfg = MakePreset(L"nord");
        REQUIRE(cfg.isDarkWindow == true);
        REQUIRE(cfg.name == L"nord");
        REQUIRE(cfg.colors.bgBase == 0x2E3440);
        REQUIRE(cfg.colors.accent == 0x88C0D0);
    }

    SECTION("Dracula preset") {
        auto cfg = MakePreset(L"dracula");
        REQUIRE(cfg.isDarkWindow == true);
        REQUIRE(cfg.name == L"dracula");
        REQUIRE(cfg.colors.bgBase == 0x282A36);
        REQUIRE(cfg.colors.accent == 0xBD93F9);
    }

    SECTION("Tokyo Night preset") {
        auto cfg = MakePreset(L"tokyo-night");
        REQUIRE(cfg.isDarkWindow == true);
        REQUIRE(cfg.name == L"tokyo-night");
        REQUIRE(cfg.colors.bgBase == 0x1A1B26);
        REQUIRE(cfg.colors.accent == 0x7AA2F7);
    }

    SECTION("Unknown preset falls back to dark") {
        auto cfg = MakePreset(L"unknown");
        REQUIRE(cfg.name == L"dark");
        REQUIRE(cfg.isDarkWindow == true);
    }

    SECTION("Alias 'minuit' maps to dark") {
        auto cfg = MakePreset(L"minuit");
        REQUIRE(cfg.name == L"dark");
    }

    SECTION("Alias 'oled' maps to midnight (dark)") {
        auto cfg = MakePreset(L"oled");
        REQUIRE(cfg.name == L"dark");
    }
}

TEST_CASE("Theme - Current() returns config", "[Theme][Current]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_current";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());
    const auto& cfg = theme.Current();

    REQUIRE(cfg.name == L"dark");
    REQUIRE(cfg.isDarkWindow == true);
    REQUIRE(cfg.tabPosition == TabPosition::Top);
    REQUIRE(cfg.compactMode == false);
    REQUIRE(cfg.showBookmarksBar == true);
    REQUIRE(cfg.showAdBlockBadge == true);
    REQUIRE(cfg.sidebarWidth == 210);
    REQUIRE(cfg.fontSize == 14);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - ApplyPreset changes theme", "[Theme][ApplyPreset]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_apply";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());

    theme.ApplyPreset(L"light");
    const auto& cfg = theme.Current();
    REQUIRE(cfg.name == L"light");
    REQUIRE(cfg.isDarkWindow == false);
    REQUIRE(cfg.colors.bgBase == RGB(0xFF, 0xFF, 0xFF));

    theme.ApplyPreset(L"nord");
    REQUIRE(cfg.name == L"nord");
    REQUIRE(cfg.isDarkWindow == true);

    theme.ApplyPreset(L"dracula");
    REQUIRE(cfg.name == L"dracula");

    theme.ApplyPreset(L"tokyo-night");
    REQUIRE(cfg.name == L"tokyo-night");

    theme.ApplyPreset(L"dark");
    REQUIRE(cfg.name == L"dark");
    REQUIRE(cfg.isDarkWindow == true);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - ApplyPreset preserves layout settings", "[Theme][ApplyPreset][Preserve]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_preserve";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());

    theme.Current().tabPosition = TabPosition::Left;
    theme.Current().compactMode = true;
    theme.Current().showBookmarksBar = false;
    theme.Current().showAdBlockBadge = false;
    theme.Current().sidebarWidth = 300;
    theme.Current().fontName = L"Consolas";
    theme.Current().fontSize = 16;
    theme.Save();

    theme.ApplyPreset(L"light");

    const auto& cfg = theme.Current();
    REQUIRE(cfg.tabPosition == TabPosition::Left);
    REQUIRE(cfg.compactMode == true);
    REQUIRE(cfg.showBookmarksBar == false);
    REQUIRE(cfg.showAdBlockBadge == false);
    REQUIRE(cfg.sidebarWidth == 300);
    REQUIRE(cfg.fontName == L"Consolas");
    REQUIRE(cfg.fontSize == 16);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - ToggleTabPosition", "[Theme][ToggleTabPosition]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_toggle_pos";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());
    REQUIRE(theme.Current().tabPosition == TabPosition::Top);

    theme.ToggleTabPosition();
    REQUIRE(theme.Current().tabPosition == TabPosition::Left);

    theme.ToggleTabPosition();
    REQUIRE(theme.Current().tabPosition == TabPosition::Top);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - ToggleCompactMode", "[Theme][ToggleCompactMode]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_toggle_compact";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());
    REQUIRE(theme.Current().compactMode == false);

    theme.ToggleCompactMode();
    REQUIRE(theme.Current().compactMode == true);

    theme.ToggleCompactMode();
    REQUIRE(theme.Current().compactMode == false);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - ToggleBookmarksBar", "[Theme][ToggleBookmarksBar]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_toggle_bookmarks";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());
    REQUIRE(theme.Current().showBookmarksBar == true);

    theme.ToggleBookmarksBar();
    REQUIRE(theme.Current().showBookmarksBar == false);

    theme.ToggleBookmarksBar();
    REQUIRE(theme.Current().showBookmarksBar == true);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - SetShowBookmarksBar", "[Theme][SetShowBookmarksBar]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_set_bookmarks";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());

    theme.SetShowBookmarksBar(false);
    REQUIRE(theme.Current().showBookmarksBar == false);

    theme.SetShowBookmarksBar(true);
    REQUIRE(theme.Current().showBookmarksBar == true);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - SetShowAdBlockBadge", "[Theme][SetShowAdBlockBadge]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_set_adblock";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());

    theme.SetShowAdBlockBadge(false);
    REQUIRE(theme.Current().showAdBlockBadge == false);

    theme.SetShowAdBlockBadge(true);
    REQUIRE(theme.Current().showAdBlockBadge == true);

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - Persistence (Load/Save/Reload)", "[Theme][Persistence]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_persist";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    {
        TestThemeManager theme(tempDir.wstring());
        theme.ApplyPreset(L"nord");
        theme.SetShowBookmarksBar(false);
        theme.ToggleTabPosition();
        theme.Current().sidebarWidth = 250;
        theme.Save();
    }

    {
        TestThemeManager theme2(tempDir.wstring());
        const auto& cfg = theme2.Current();
        REQUIRE(cfg.name == L"nord");
        REQUIRE(cfg.showBookmarksBar == false);
        REQUIRE(cfg.tabPosition == TabPosition::Left);
        REQUIRE(cfg.sidebarWidth == 250);
    }

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - Reload refreshes from disk", "[Theme][Reload]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "theme_test_reload";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestThemeManager theme(tempDir.wstring());
    theme.ApplyPreset(L"light");
    REQUIRE(theme.Current().name == L"light");

    TestThemeManager theme2(tempDir.wstring());
    theme2.ApplyPreset(L"dark");

    theme.Reload();
    REQUIRE(theme.Current().name == L"dark");

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Theme - ParseColor", "[Theme][ParseColor]") {
    COLORREF c;
    REQUIRE(ParseColor(L"#FF0000", c));
    REQUIRE(c == RGB(0xFF, 0x00, 0x00));

    REQUIRE(ParseColor(L"#00FF00", c));
    REQUIRE(c == RGB(0x00, 0xFF, 0x00));

    REQUIRE(ParseColor(L"#0000FF", c));
    REQUIRE(c == RGB(0x00, 0x00, 0xFF));

    REQUIRE(ParseColor(L"#1A1B26", c));
    REQUIRE(c == RGB(0x1A, 0x1B, 0x26));

    REQUIRE_FALSE(ParseColor(L"FF0000", c)); // missing #
    REQUIRE_FALSE(ParseColor(L"#FF00", c));  // too short
    REQUIRE_FALSE(ParseColor(L"#GGGGGG", c)); // invalid hex
}