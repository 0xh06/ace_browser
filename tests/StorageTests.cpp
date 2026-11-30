#include "catch.hpp"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>

#include <string>
#include <string_view>
#include <vector>
#include <filesystem>
#include <fstream>
#include <chrono>
#include <ctime>
#include <algorithm>

namespace {

struct Bookmark {
    std::wstring title;
    std::wstring url;
};

struct HistoryEntry {
    std::wstring title;
    std::wstring url;
    std::wstring timestamp;
};

struct SearchEngine {
    std::wstring name;
    std::wstring shortName;
    std::wstring searchUrl;
    std::wstring suggestUrl;
    std::wstring iconUrl;
    bool isDefault = false;
};

struct SearchHistoryEntry {
    std::wstring query;
    std::wstring engine;
    std::wstring timestamp;
};

static std::string ToUtf8(const std::wstring& wstr) {
    if (wstr.empty()) return {};
    int size = WideCharToMultiByte(CP_UTF8, 0, wstr.data(), static_cast<int>(wstr.size()), nullptr, 0, nullptr, nullptr);
    std::string result(size, '\0');
    WideCharToMultiByte(CP_UTF8, 0, wstr.data(), static_cast<int>(wstr.size()), result.data(), size, nullptr, nullptr);
    return result;
}

static std::wstring FromUtf8(const std::string& str) {
    if (str.empty()) return {};
    int size = MultiByteToWideChar(CP_UTF8, 0, str.data(), static_cast<int>(str.size()), nullptr, 0);
    std::wstring result(size, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, str.data(), static_cast<int>(str.size()), result.data(), size);
    return result;
}

static std::wstring SanitizeField(std::wstring value) {
    std::replace(value.begin(), value.end(), L'\t', L' ');
    std::replace(value.begin(), value.end(), L'\r', L' ');
    std::replace(value.begin(), value.end(), L'\n', L' ');
    return value;
}

static std::wstring CurrentTimestamp() {
    auto now = std::chrono::system_clock::now();
    std::time_t tt = std::chrono::system_clock::to_time_t(now);
    std::tm tm{};
    localtime_s(&tm, &tt);
    std::wostringstream oss;
    oss << std::put_time(&tm, L"%Y-%m-%d %H:%M:%S");
    return oss.str();
}

static bool WriteFileAtomic(const std::filesystem::path& path, const std::string& content) {
    std::filesystem::path tempPath = path;
    tempPath += L".tmp";
    {
        std::ofstream out(tempPath, std::ios::trunc | std::ios::binary);
        if (!out) return false;
        out.write(content.data(), static_cast<std::streamsize>(content.size()));
        out.flush();
        if (!out) {
            out.close();
            std::error_code ec;
            std::filesystem::remove(tempPath, ec);
            return false;
        }
    }
    if (!MoveFileExW(tempPath.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        std::error_code ec;
        std::filesystem::remove(tempPath, ec);
        return false;
    }
    return true;
}

class TestStorage {
public:
    explicit TestStorage(const std::wstring& dataDir = {}) : dataDir_(dataDir) {
        if (dataDir_.empty()) {
            dataDir_ = (std::filesystem::temp_directory_path() / "nova_storage_test").wstring();
        }
        std::filesystem::create_directories(dataDir_);
        LoadBookmarks();
        LoadHistory();
        LoadSearchEngines();
        LoadSearchHistory();
    }

    ~TestStorage() {
        // Cleanup is handled by test cases
    }

    const std::vector<Bookmark>& Bookmarks() const noexcept { return bookmarks_; }
    const std::vector<HistoryEntry>& History() const noexcept { return history_; }
    const std::vector<SearchEngine>& SearchEngines() const noexcept { return searchEngines_; }
    const std::vector<SearchHistoryEntry>& SearchHistory() const noexcept { return searchHistory_; }

    bool IsBookmarked(const std::wstring& url) const {
        return std::any_of(bookmarks_.begin(), bookmarks_.end(),
                           [&](const Bookmark& b) { return b.url == url; });
    }

    void ToggleBookmark(const std::wstring& title, const std::wstring& url) {
        if (url.empty() || url == L"about:blank") return;
        auto it = std::find_if(bookmarks_.begin(), bookmarks_.end(),
                               [&](const Bookmark& b) { return b.url == url; });
        if (it != bookmarks_.end()) {
            bookmarks_.erase(it);
        } else {
            bookmarks_.push_back({SanitizeField(title.empty() ? url : title), SanitizeField(url)});
        }
        SaveBookmarks();
    }

    void AddHistory(const std::wstring& title, const std::wstring& url) {
        if (url.empty() || url == L"about:blank") return;
        if (!history_.empty() && history_.back().url == url) {
            if (!title.empty()) {
                history_.back().title = SanitizeField(title);
                SaveHistory();
            }
            return;
        }
        history_.push_back({SanitizeField(title.empty() ? url : title), SanitizeField(url), CurrentTimestamp()});
        if (history_.size() > 500) {
            history_.erase(history_.begin(), history_.begin() + (history_.size() - 500));
        }
        SaveHistory();
    }

    void ClearHistory() {
        history_.clear();
        SaveHistory();
    }

    void SaveSession(const std::vector<std::wstring>& urls) const {
        std::string content;
        for (const auto& u : urls) {
            if (!u.empty() && u != L"about:blank") {
                content += ToUtf8(u);
                content += '\n';
            }
        }
        WriteFileAtomic(std::filesystem::path(dataDir_) / "session.txt", content);
    }

    std::vector<std::wstring> LoadSession() const {
        std::vector<std::wstring> urls;
        std::ifstream in(std::filesystem::path(dataDir_) / "session.txt");
        if (!in) return urls;
        std::string line;
        while (std::getline(in, line)) {
            if (!line.empty() && line.back() == '\r') line.pop_back();
            if (!line.empty()) urls.push_back(FromUtf8(line));
        }
        return urls;
    }

    const std::wstring& DataDir() const noexcept { return dataDir_; }

    void Cleanup() {
        std::filesystem::remove_all(dataDir_);
    }

    void LoadSearchEngines() {
        std::ifstream in(std::filesystem::path(dataDir_) / "search_engines.tsv");
        if (!in) {
            // Initialize with default search engines
            searchEngines_ = {
                {L"Google", L"g", L"https://www.google.com/search?q={query}", L"https://suggestqueries.google.com/complete/search?client=chrome&q={query}", L"https://www.google.com/favicon.ico", true},
                {L"DuckDuckGo", L"ddg", L"https://duckduckgo.com/?q={query}", L"https://duckduckgo.com/ac/?q={query}", L"https://duckduckgo.com/favicon.ico", false},
                {L"Bing", L"b", L"https://www.bing.com/search?q={query}", L"https://api.bing.com/osjson.aspx?query={query}", L"https://www.bing.com/favicon.ico", false},
                {L"Brave", L"brave", L"https://search.brave.com/search?q={query}", L"https://search.brave.com/api/suggest?q={query}", L"https://search.brave.com/favicon.ico", false},
                {L"Startpage", L"sp", L"https://www.startpage.com/sp/search?q={query}", L"https://www.startpage.com/sp/suggestions?q={query}", L"https://www.startpage.com/favicon.ico", false},
                {L"Qwant", L"qw", L"https://www.qwant.com/?q={query}", L"https://api.qwant.com/v3/suggest?q={query}", L"https://www.qwant.com/favicon.ico", false}
            };
            SaveSearchEngines();
            return;
        }
        std::string line;
        while (std::getline(in, line)) {
            auto s1 = line.find('\t');
            if (s1 == std::string::npos) continue;
            auto s2 = line.find('\t', s1 + 1);
            if (s2 == std::string::npos) continue;
            auto s3 = line.find('\t', s2 + 1);
            if (s3 == std::string::npos) continue;
            auto s4 = line.find('\t', s3 + 1);
            if (s4 == std::string::npos) continue;
            auto s5 = line.find('\t', s4 + 1);
            if (s5 == std::string::npos) continue;
            SearchEngine engine;
            engine.name = FromUtf8(line.substr(0, s1));
            engine.shortName = FromUtf8(line.substr(s1 + 1, s2 - s1 - 1));
            engine.searchUrl = FromUtf8(line.substr(s2 + 1, s3 - s2 - 1));
            engine.suggestUrl = FromUtf8(line.substr(s3 + 1, s4 - s3 - 1));
            engine.iconUrl = FromUtf8(line.substr(s4 + 1, s5 - s4 - 1));
            engine.isDefault = (line.substr(s5 + 1) == "1");
            searchEngines_.push_back(engine);
        }
        // Ensure at least one default
        bool hasDefault = false;
        for (auto& e : searchEngines_) {
            if (e.isDefault) {
                hasDefault = true;
                break;
            }
        }
        if (!hasDefault && !searchEngines_.empty()) {
            searchEngines_[0].isDefault = true;
            SaveSearchEngines();
        }
    }

    void SaveSearchEngines() const {
        std::string content;
        for (const auto& e : searchEngines_) {
            content += ToUtf8(e.name) + '\t' + ToUtf8(e.shortName) + '\t' + ToUtf8(e.searchUrl) + '\t' +
                       ToUtf8(e.suggestUrl) + '\t' + ToUtf8(e.iconUrl) + '\t' + (e.isDefault ? "1" : "0") + '\n';
        }
        WriteFileAtomic(std::filesystem::path(dataDir_) / "search_engines.tsv", content);
    }

    void LoadSearchHistory() {
        std::ifstream in(std::filesystem::path(dataDir_) / "search_history.tsv");
        if (!in) return;
        std::string line;
        while (std::getline(in, line)) {
            auto s1 = line.find('\t');
            if (s1 == std::string::npos) continue;
            auto s2 = line.find('\t', s1 + 1);
            if (s2 == std::string::npos) continue;
            searchHistory_.push_back({
                FromUtf8(line.substr(0, s1)),
                FromUtf8(line.substr(s1 + 1, s2 - s1 - 1)),
                FromUtf8(line.substr(s2 + 1))
            });
        }
    }

    void SaveSearchHistory() const {
        std::string content;
        for (const auto& h : searchHistory_) {
            content += ToUtf8(h.query) + '\t' + ToUtf8(h.engine) + '\t' + ToUtf8(h.timestamp) + '\n';
        }
        WriteFileAtomic(std::filesystem::path(dataDir_) / "search_history.tsv", content);
    }

    void AddSearchHistoryEntry(const SearchHistoryEntry& entry) {
        searchHistory_.push_back(entry);
        if (searchHistory_.size() > 1000) {
            searchHistory_.erase(searchHistory_.begin(),
                                 searchHistory_.begin() + (searchHistory_.size() - 1000));
        }
    }

    void ClearSearchHistoryEntries() {
        searchHistory_.clear();
    }

    void SetDefaultSearchEngine(const std::wstring& shortName) {
        for (auto& e : searchEngines_) {
            e.isDefault = (e.shortName == shortName);
        }
    }

    std::vector<SearchEngine>& mutableSearchEngines() { return searchEngines_; }

private:
    void LoadBookmarks() {
        std::ifstream in(std::filesystem::path(dataDir_) / "bookmarks.tsv");
        if (!in) return;
        std::string line;
        while (std::getline(in, line)) {
            auto sep = line.find('\t');
            if (sep == std::string::npos) continue;
            bookmarks_.push_back({FromUtf8(line.substr(0, sep)), FromUtf8(line.substr(sep + 1))});
        }
    }

    void SaveBookmarks() const {
        std::string content;
        for (const auto& b : bookmarks_) {
            content += ToUtf8(b.title) + '\t' + ToUtf8(b.url) + '\n';
        }
        WriteFileAtomic(std::filesystem::path(dataDir_) / "bookmarks.tsv", content);
    }

    void LoadHistory() {
        std::ifstream in(std::filesystem::path(dataDir_) / "history.tsv");
        if (!in) return;
        std::string line;
        while (std::getline(in, line)) {
            auto s1 = line.find('\t');
            if (s1 == std::string::npos) continue;
            auto s2 = line.find('\t', s1 + 1);
            if (s2 == std::string::npos) continue;
            history_.push_back({
                FromUtf8(line.substr(0, s1)),
                FromUtf8(line.substr(s1 + 1, s2 - s1 - 1)),
                FromUtf8(line.substr(s2 + 1))
            });
        }
    }

    void SaveHistory() const {
        std::string content;
        for (const auto& h : history_) {
            content += ToUtf8(h.title) + '\t' + ToUtf8(h.url) + '\t' + ToUtf8(h.timestamp) + '\n';
        }
        WriteFileAtomic(std::filesystem::path(dataDir_) / "history.tsv", content);
    }

    std::wstring dataDir_;
    std::vector<Bookmark> bookmarks_;
    std::vector<HistoryEntry> history_;
    std::vector<SearchEngine> searchEngines_;
    std::vector<SearchHistoryEntry> searchHistory_;
};

} // namespace

TEST_CASE("Storage - Bookmarks", "[Storage][Bookmarks]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "storage_test_bookmarks";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestStorage storage(tempDir.wstring());

    SECTION("Initially empty") {
        REQUIRE(storage.Bookmarks().empty());
        REQUIRE_FALSE(storage.IsBookmarked(L"https://example.com"));
    }

    SECTION("Add bookmark") {
        storage.ToggleBookmark(L"Example", L"https://example.com");
        REQUIRE(storage.Bookmarks().size() == 1);
        REQUIRE(storage.Bookmarks()[0].title == L"Example");
        REQUIRE(storage.Bookmarks()[0].url == L"https://example.com");
        REQUIRE(storage.IsBookmarked(L"https://example.com"));
    }

    SECTION("Add bookmark without title uses URL") {
        storage.ToggleBookmark(L"", L"https://example.com");
        REQUIRE(storage.Bookmarks()[0].title == L"https://example.com");
    }

    SECTION("Remove bookmark (toggle twice)") {
        storage.ToggleBookmark(L"Example", L"https://example.com");
        storage.ToggleBookmark(L"Example", L"https://example.com");
        REQUIRE(storage.Bookmarks().empty());
        REQUIRE_FALSE(storage.IsBookmarked(L"https://example.com"));
    }

    SECTION("Multiple bookmarks") {
        storage.ToggleBookmark(L"Google", L"https://google.com");
        storage.ToggleBookmark(L"GitHub", L"https://github.com");
        storage.ToggleBookmark(L"DuckDuckGo", L"https://duckduckgo.com");
        REQUIRE(storage.Bookmarks().size() == 3);
    }

    SECTION("Does not add about:blank") {
        storage.ToggleBookmark(L"Blank", L"about:blank");
        REQUIRE(storage.Bookmarks().empty());
    }

    SECTION("Does not add empty URL") {
        storage.ToggleBookmark(L"Empty", L"");
        REQUIRE(storage.Bookmarks().empty());
    }

    SECTION("Sanitizes title and URL") {
        storage.ToggleBookmark(L"Title\twith\ttabs", L"https://example.com?foo=bar");
        REQUIRE(storage.Bookmarks()[0].title == L"Title with tabs");
        REQUIRE(storage.Bookmarks()[0].url == L"https://example.com?foo=bar");
    }

    SECTION("Persistence across instances") {
        storage.ToggleBookmark(L"Persist", L"https://persist.com");

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.Bookmarks().size() == 1);
        REQUIRE(storage2.Bookmarks()[0].title == L"Persist");
        REQUIRE(storage2.Bookmarks()[0].url == L"https://persist.com");
    }

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Storage - History", "[Storage][History]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "storage_test_history";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestStorage storage(tempDir.wstring());

    SECTION("Initially empty") {
        REQUIRE(storage.History().empty());
    }

    SECTION("Add history entry") {
        storage.AddHistory(L"Example", L"https://example.com");
        REQUIRE(storage.History().size() == 1);
        REQUIRE(storage.History()[0].title == L"Example");
        REQUIRE(storage.History()[0].url == L"https://example.com");
        REQUIRE_FALSE(storage.History()[0].timestamp.empty());
    }

    SECTION("Add history without title uses URL") {
        storage.AddHistory(L"", L"https://example.com");
        REQUIRE(storage.History()[0].title == L"https://example.com");
    }

    SECTION("Multiple entries") {
        storage.AddHistory(L"One", L"https://one.com");
        storage.AddHistory(L"Two", L"https://two.com");
        storage.AddHistory(L"Three", L"https://three.com");
        REQUIRE(storage.History().size() == 3);
        // Oldest first (insertion order)
        REQUIRE(storage.History()[0].url == L"https://one.com");
        REQUIRE(storage.History()[2].url == L"https://three.com");
    }

    SECTION("Avoids consecutive duplicates") {
        storage.AddHistory(L"Example", L"https://example.com");
        storage.AddHistory(L"Example", L"https://example.com");
        REQUIRE(storage.History().size() == 1);
    }

    SECTION("Updates title for consecutive duplicate") {
        storage.AddHistory(L"Old Title", L"https://example.com");
        storage.AddHistory(L"New Title", L"https://example.com");
        REQUIRE(storage.History().size() == 1);
        REQUIRE(storage.History()[0].title == L"New Title");
    }

    SECTION("Non-consecutive duplicates allowed") {
        storage.AddHistory(L"One", L"https://one.com");
        storage.AddHistory(L"Two", L"https://two.com");
        storage.AddHistory(L"One Again", L"https://one.com");
        REQUIRE(storage.History().size() == 3);
    }

    SECTION("Does not add about:blank") {
        storage.AddHistory(L"Blank", L"about:blank");
        REQUIRE(storage.History().empty());
    }

    SECTION("Does not add empty URL") {
        storage.AddHistory(L"Empty", L"");
        REQUIRE(storage.History().empty());
    }

    SECTION("Sanitizes fields") {
        storage.AddHistory(L"Title\twith\ttabs", L"https://example.com?foo=bar");
        REQUIRE(storage.History()[0].title == L"Title with tabs");
        REQUIRE(storage.History()[0].url == L"https://example.com?foo=bar");
    }

    SECTION("Clear history") {
        storage.AddHistory(L"One", L"https://one.com");
        storage.AddHistory(L"Two", L"https://two.com");
        storage.ClearHistory();
        REQUIRE(storage.History().empty());
    }

    SECTION("Max 500 entries - older entries removed") {
        for (int i = 0; i < 505; ++i) {
            storage.AddHistory(L"Entry " + std::to_wstring(i), L"https://example.com/" + std::to_wstring(i));
        }
        REQUIRE(storage.History().size() == 500);
        // After removing oldest 5 entries, index 0 = entry 5, index 499 = entry 504
        REQUIRE(storage.History()[0].url == L"https://example.com/5");
        REQUIRE(storage.History()[499].url == L"https://example.com/504");
    }

    SECTION("Persistence across instances") {
        storage.AddHistory(L"Persist", L"https://persist.com");

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.History().size() == 1);
        REQUIRE(storage2.History()[0].title == L"Persist");
        REQUIRE(storage2.History()[0].url == L"https://persist.com");
    }

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Storage - Session", "[Storage][Session]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "storage_test_session";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestStorage storage(tempDir.wstring());

    SECTION("Save and load session") {
        std::vector<std::wstring> urls = {
            L"https://example.com",
            L"https://google.com",
            L"https://github.com"
        };
        storage.SaveSession(urls);

        auto loaded = storage.LoadSession();
        REQUIRE(loaded.size() == 3);
        REQUIRE(loaded[0] == L"https://example.com");
        REQUIRE(loaded[1] == L"https://google.com");
        REQUIRE(loaded[2] == L"https://github.com");
    }

    SECTION("Skips empty and about:blank URLs") {
        std::vector<std::wstring> urls = {
            L"https://example.com",
            L"",
            L"about:blank",
            L"https://google.com"
        };
        storage.SaveSession(urls);

        auto loaded = storage.LoadSession();
        REQUIRE(loaded.size() == 2);
        REQUIRE(loaded[0] == L"https://example.com");
        REQUIRE(loaded[1] == L"https://google.com");
    }

    SECTION("Load non-existent session returns empty") {
        auto loaded = storage.LoadSession();
        REQUIRE(loaded.empty());
    }

    SECTION("Persistence across instances") {
        std::vector<std::wstring> urls = {L"https://persist.com"};
        storage.SaveSession(urls);

        TestStorage storage2(tempDir.wstring());
        auto loaded = storage2.LoadSession();
        REQUIRE(loaded.size() == 1);
        REQUIRE(loaded[0] == L"https://persist.com");
    }

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Storage - UTF-8 handling", "[Storage][UTF8]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "storage_test_utf8";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestStorage storage(tempDir.wstring());

    SECTION("Unicode bookmark title") {
        storage.ToggleBookmark(L"GitHub ❤️ Open Source", L"https://github.com");
        REQUIRE(storage.Bookmarks()[0].title == L"GitHub ❤️ Open Source");

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.Bookmarks()[0].title == L"GitHub ❤️ Open Source");
    }

    SECTION("Unicode history title") {
        storage.AddHistory(L"Café é", L"https://cafe.com");
        REQUIRE(storage.History()[0].title == L"Café é");

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.History()[0].title == L"Café é");
    }

    SECTION("Emoji in title") {
        storage.ToggleBookmark(L"\U0001F680 Rocket", L"https://rocket.com");
        REQUIRE(storage.Bookmarks()[0].title == L"\U0001F680 Rocket");

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.Bookmarks()[0].title == L"\U0001F680 Rocket");
    }

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Storage - DataDir", "[Storage][DataDir]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "storage_test_datadir";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestStorage storage(tempDir.wstring());
    REQUIRE(storage.DataDir() == tempDir.wstring());

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Storage - Search Engines", "[Storage][SearchEngines]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "storage_test_search_engines";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestStorage storage(tempDir.wstring());

    SECTION("Default engines loaded") {
        REQUIRE(storage.SearchEngines().size() == 6);
        // Check defaults
        std::vector<std::wstring> expectedNames = {L"Google", L"DuckDuckGo", L"Bing", L"Brave", L"Startpage", L"Qwant"};
        for (size_t i = 0; i < expectedNames.size(); ++i) {
            REQUIRE(storage.SearchEngines()[i].name == expectedNames[i]);
        }
        // Google is default
        bool hasDefault = false;
        for (const auto& e : storage.SearchEngines()) {
            if (e.isDefault) {
                hasDefault = true;
                REQUIRE(e.name == L"Google");
                REQUIRE(e.shortName == L"g");
                break;
            }
        }
        REQUIRE(hasDefault);
    }

    SECTION("GetDefaultSearchEngine") {
        const auto* def = storage.SearchEngines().size() > 0 ? &storage.SearchEngines()[0] : nullptr;
        // Find default
        const SearchEngine* defaultEngine = nullptr;
        for (const auto& e : storage.SearchEngines()) {
            if (e.isDefault) { defaultEngine = &e; break; }
        }
        REQUIRE(defaultEngine != nullptr);
        REQUIRE(defaultEngine->name == L"Google");
        REQUIRE(defaultEngine->shortName == L"g");
    }

    SECTION("GetSearchEngine by shortName") {
        const SearchEngine* g = nullptr;
        for (const auto& e : storage.SearchEngines()) {
            if (e.shortName == L"g") { g = &e; break; }
        }
        REQUIRE(g != nullptr);
        REQUIRE(g->name == L"Google");

        const SearchEngine* ddg = nullptr;
        for (const auto& e : storage.SearchEngines()) {
            if (e.shortName == L"ddg") { ddg = &e; break; }
        }
        REQUIRE(ddg != nullptr);
        REQUIRE(ddg->name == L"DuckDuckGo");

        const SearchEngine* notFound = nullptr;
        for (const auto& e : storage.SearchEngines()) {
            if (e.shortName == L"nonexistent") { notFound = &e; break; }
        }
        REQUIRE(notFound == nullptr);
    }

    SECTION("SetDefaultSearchEngine") {
        storage.SetDefaultSearchEngine(L"ddg");
        storage.SaveSearchEngines();

        TestStorage storage2(tempDir.wstring());
        const SearchEngine* defaultEngine = nullptr;
        for (const auto& e : storage2.SearchEngines()) {
            if (e.isDefault) { defaultEngine = &e; break; }
        }
        REQUIRE(defaultEngine != nullptr);
        REQUIRE(defaultEngine->shortName == L"ddg");
        REQUIRE(defaultEngine->name == L"DuckDuckGo");
    }

    SECTION("AddCustomSearchEngine") {
        SearchEngine custom;
        custom.name = L"Custom";
        custom.shortName = L"cst";
        custom.searchUrl = L"https://custom.com/search?q={query}";
        custom.suggestUrl = L"https://custom.com/suggest?q={query}";
        custom.iconUrl = L"https://custom.com/favicon.ico";
        custom.isDefault = false;

        storage.mutableSearchEngines().push_back(custom);
        storage.SaveSearchEngines();

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.SearchEngines().size() == 7);
        bool found = false;
        for (const auto& e : storage2.SearchEngines()) {
            if (e.shortName == L"cst") {
                found = true;
                REQUIRE(e.name == L"Custom");
                break;
            }
        }
        REQUIRE(found);
    }

    SECTION("RemoveSearchEngine") {
        auto& engines = storage.mutableSearchEngines();
        auto it = std::remove_if(engines.begin(), engines.end(),
                                 [](const SearchEngine& e) { return e.shortName == L"b"; });
        engines.erase(it, engines.end());
        storage.SaveSearchEngines();

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.SearchEngines().size() == 5);
        for (const auto& e : storage2.SearchEngines()) {
            REQUIRE(e.shortName != L"b");
        }
    }

    SECTION("Persistence across instances") {
        storage.SetDefaultSearchEngine(L"b");
        storage.SaveSearchEngines();

        TestStorage storage2(tempDir.wstring());
        const SearchEngine* defaultEngine = nullptr;
        for (const auto& e : storage2.SearchEngines()) {
            if (e.isDefault) { defaultEngine = &e; break; }
        }
        REQUIRE(defaultEngine != nullptr);
        REQUIRE(defaultEngine->shortName == L"b");
    }

    std::filesystem::remove_all(tempDir);
}

TEST_CASE("Storage - Search History", "[Storage][SearchHistory]") {
    std::filesystem::path tempDir = std::filesystem::temp_directory_path() / "storage_test_search_history";
    std::filesystem::remove_all(tempDir);
    std::filesystem::create_directories(tempDir);

    TestStorage storage(tempDir.wstring());

    SECTION("Initially empty") {
        REQUIRE(storage.SearchHistory().empty());
    }

    SECTION("Add search history entry") {
        SearchHistoryEntry entry{L"test query", L"g", L"2024-01-01 12:00:00"};
        storage.AddSearchHistoryEntry(entry);
        storage.SaveSearchHistory();

        REQUIRE(storage.SearchHistory().size() == 1);
        REQUIRE(storage.SearchHistory()[0].query == L"test query");
        REQUIRE(storage.SearchHistory()[0].engine == L"g");
        REQUIRE(storage.SearchHistory()[0].timestamp == L"2024-01-01 12:00:00");
    }

    SECTION("Multiple entries") {
        storage.AddSearchHistoryEntry({L"first query", L"g", L"2024-01-01 10:00:00"});
        storage.AddSearchHistoryEntry({L"second query", L"ddg", L"2024-01-01 11:00:00"});
        storage.AddSearchHistoryEntry({L"third query", L"b", L"2024-01-01 12:00:00"});
        storage.SaveSearchHistory();

        REQUIRE(storage.SearchHistory().size() == 3);
        REQUIRE(storage.SearchHistory()[0].query == L"first query");
        REQUIRE(storage.SearchHistory()[2].query == L"third query");
    }

    SECTION("Max 1000 entries") {
        for (int i = 0; i < 1005; ++i) {
            SearchHistoryEntry entry{L"query " + std::to_wstring(i), L"g", L"2024-01-01 12:00:00"};
            storage.AddSearchHistoryEntry(entry);
        }
        storage.SaveSearchHistory();

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.SearchHistory().size() == 1000);
        REQUIRE(storage2.SearchHistory()[0].query == L"query 5");
        REQUIRE(storage2.SearchHistory()[999].query == L"query 1004");
    }

    SECTION("Clear search history") {
        storage.AddSearchHistoryEntry({L"first", L"g", L"2024-01-01 10:00:00"});
        storage.AddSearchHistoryEntry({L"second", L"ddg", L"2024-01-01 11:00:00"});
        storage.SaveSearchHistory();

        storage.ClearSearchHistoryEntries();
        storage.SaveSearchHistory();

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.SearchHistory().empty());
    }

    SECTION("Persistence across instances") {
        storage.AddSearchHistoryEntry({L"persist query", L"g", L"2024-01-01 10:00:00"});
        storage.SaveSearchHistory();

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.SearchHistory().size() == 1);
        REQUIRE(storage2.SearchHistory()[0].query == L"persist query");
        REQUIRE(storage2.SearchHistory()[0].engine == L"g");
    }

    SECTION("Unicode query") {
        storage.AddSearchHistoryEntry({L"café 🚀 搜索", L"g", L"2024-01-01 12:00:00"});
        storage.SaveSearchHistory();

        TestStorage storage2(tempDir.wstring());
        REQUIRE(storage2.SearchHistory()[0].query == L"café 🚀 搜索");
    }

    std::filesystem::remove_all(tempDir);
}