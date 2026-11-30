#include "catch.hpp"

#include <string>
#include <cwctype>

static std::wstring StripTrackingParams(const std::wstring& url) {
    auto qPos = url.find(L'?');
    if (qPos == std::wstring::npos) return url;

    std::wstring base = url.substr(0, qPos);
    std::wstring query = url.substr(qPos + 1);
    std::wstring fragment;
    auto hashPos = query.find(L'#');
    if (hashPos != std::wstring::npos) {
        fragment = query.substr(hashPos);
        query = query.substr(0, hashPos);
    }

    std::wstring kept;
    size_t start = 0;
    while (start <= query.size()) {
        size_t amp = query.find(L'&', start);
        std::wstring param = (amp == std::wstring::npos) ? query.substr(start) : query.substr(start, amp - start);
        auto eq = param.find(L'=');
        std::wstring key = (eq == std::wstring::npos) ? param : param.substr(0, eq);

        bool isTracker = (key.rfind(L"utm_", 0) == 0 || key == L"fbclid" || key == L"gclid" ||
                          key == L"mc_cid" || key == L"mc_eid" || key == L"igshid");
        if (!isTracker && !param.empty()) {
            if (!kept.empty()) kept += L'&';
            kept += param;
        }
        if (amp == std::wstring::npos) break;
        start = amp + 1;
    }

    if (kept.empty()) {
        return base + fragment;
    }
    return std::wstring(base) + L'?' + kept + fragment;
}

static std::wstring NormalizeInputToUrl(const std::wstring& input) {
    if (input.find(L"://") != std::wstring::npos ||
        input.rfind(L"about:", 0) == 0 ||
        input.rfind(L"file://", 0) == 0) {
        return StripTrackingParams(input);
    }

    auto encodeQuery = [](const std::wstring& text) {
        std::wstring query;
        query.reserve(text.size() * 3);
        for (wchar_t c : text) {
            if (c == L' ') {
                query += L'+';
            } else if (std::iswalnum(c) || c == L'-' || c == L'_' || c == L'.') {
                query += c;
            } else {
                wchar_t buf[8];
                swprintf_s(buf, L"%%%02X", static_cast<unsigned int>(c & 0xFF));
                query += buf;
            }
        }
        return query;
    };

    if (input.rfind(L"g ", 0) == 0) return L"https://www.google.com/search?q=" + encodeQuery(input.substr(2));
    if (input.rfind(L"yt ", 0) == 0) return L"https://www.youtube.com/results?search_query=" + encodeQuery(input.substr(3));
    if (input.rfind(L"w ", 0) == 0) return L"https://fr.wikipedia.org/w/index.php?search=" + encodeQuery(input.substr(2));
    if (input.rfind(L"gh ", 0) == 0) return L"https://github.com/search?q=" + encodeQuery(input.substr(3));
    if (input.rfind(L"ddg ", 0) == 0) return L"https://duckduckgo.com/?q=" + encodeQuery(input.substr(4));

    bool hasSpace = input.find(L' ') != std::wstring::npos;
    bool hasDot = input.find(L'.') != std::wstring::npos;
    if (!hasSpace && (hasDot || input.rfind(L"localhost", 0) == 0)) {
        return StripTrackingParams(L"https://" + input);
    }

    return L"https://duckduckgo.com/?q=" + encodeQuery(input);
}

TEST_CASE("StripTrackingParams - removes utm_* params", "[TabManager][StripTrackingParams]") {
    SECTION("Single utm_source") {
        std::wstring result = StripTrackingParams(L"https://example.com?utm_source=newsletter");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("Multiple utm params") {
        std::wstring result = StripTrackingParams(L"https://example.com?utm_source=google&utm_medium=cpc&utm_campaign=test");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("Mixed utm and non-utm params") {
        std::wstring result = StripTrackingParams(L"https://example.com?foo=bar&utm_source=test&baz=qux");
        REQUIRE(result == L"https://example.com?foo=bar&baz=qux");
    }
    SECTION("fbclid removed") {
        std::wstring result = StripTrackingParams(L"https://example.com?fbclid=12345");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("gclid removed") {
        std::wstring result = StripTrackingParams(L"https://example.com?gclid=abcde");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("mc_cid and mc_eid removed") {
        std::wstring result = StripTrackingParams(L"https://example.com?mc_cid=abc&mc_eid=def");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("igshid removed") {
        std::wstring result = StripTrackingParams(L"https://example.com?igshid=xyz");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("Preserves fragment") {
        std::wstring result = StripTrackingParams(L"https://example.com?utm_source=test#section");
        REQUIRE(result == L"https://example.com#section");
    }
    SECTION("No query params unchanged") {
        std::wstring result = StripTrackingParams(L"https://example.com");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("Empty query with only trackers") {
        std::wstring result = StripTrackingParams(L"https://example.com?utm_source=test&fbclid=123");
        REQUIRE(result == L"https://example.com");
    }
}

TEST_CASE("NormalizeInputToUrl - search bangs", "[TabManager][NormalizeInputToUrl]") {
    SECTION("g bang -> Google") {
        std::wstring result = NormalizeInputToUrl(L"g hello world");
        REQUIRE(result == L"https://www.google.com/search?q=hello+world");
    }
    SECTION("yt bang -> YouTube") {
        std::wstring result = NormalizeInputToUrl(L"yt funny cats");
        REQUIRE(result == L"https://www.youtube.com/results?search_query=funny+cats");
    }
    SECTION("w bang -> Wikipedia FR") {
        std::wstring result = NormalizeInputToUrl(L"w c++");
        REQUIRE(result == L"https://fr.wikipedia.org/w/index.php?search=c%2B%2B");
    }
    SECTION("gh bang -> GitHub") {
        std::wstring result = NormalizeInputToUrl(L"gh microsoft/vscode");
        REQUIRE(result == L"https://github.com/search?q=microsoft%2Fvscode");
    }
    SECTION("ddg bang -> DuckDuckGo") {
        std::wstring result = NormalizeInputToUrl(L"ddg test query");
        REQUIRE(result == L"https://duckduckgo.com/?q=test+query");
    }
    SECTION("Case sensitive - no bang for uppercase") {
        std::wstring result = NormalizeInputToUrl(L"G test");
        REQUIRE(result == L"https://duckduckgo.com/?q=G+test");
    }
}

TEST_CASE("NormalizeInputToUrl - URL passthrough", "[TabManager][NormalizeInputToUrl]") {
    SECTION("Full URL with https") {
        std::wstring result = NormalizeInputToUrl(L"https://example.com/path?query=1");
        REQUIRE(result == L"https://example.com/path?query=1");
    }
    SECTION("Full URL with http") {
        std::wstring result = NormalizeInputToUrl(L"http://example.com");
        REQUIRE(result == L"http://example.com");
    }
    SECTION("about:blank") {
        std::wstring result = NormalizeInputToUrl(L"about:blank");
        REQUIRE(result == L"about:blank");
    }
    SECTION("file:// URL") {
        std::wstring result = NormalizeInputToUrl(L"file:///C:/test.html");
        REQUIRE(result == L"file:///C:/test.html");
    }
    SECTION("URL with tracking params gets stripped") {
        std::wstring result = NormalizeInputToUrl(L"https://example.com?utm_source=test&foo=bar");
        REQUIRE(result == L"https://example.com?foo=bar");
    }
}

TEST_CASE("NormalizeInputToUrl - domain detection", "[TabManager][NormalizeInputToUrl]") {
    SECTION("Simple domain -> https") {
        std::wstring result = NormalizeInputToUrl(L"example.com");
        REQUIRE(result == L"https://example.com");
    }
    SECTION("Domain with path") {
        std::wstring result = NormalizeInputToUrl(L"example.com/path");
        REQUIRE(result == L"https://example.com/path");
    }
    SECTION("Subdomain") {
        std::wstring result = NormalizeInputToUrl(L"sub.example.com");
        REQUIRE(result == L"https://sub.example.com");
    }
    SECTION("localhost") {
        std::wstring result = NormalizeInputToUrl(L"localhost:3000");
        REQUIRE(result == L"https://localhost:3000");
    }
    SECTION("Domain with query") {
        std::wstring result = NormalizeInputToUrl(L"example.com?foo=bar");
        REQUIRE(result == L"https://example.com?foo=bar");
    }
    SECTION("Domain with tracking params") {
        std::wstring result = NormalizeInputToUrl(L"example.com?utm_source=test");
        REQUIRE(result == L"https://example.com");
    }
}

TEST_CASE("NormalizeInputToUrl - search queries", "[TabManager][NormalizeInputToUrl]") {
    SECTION("Simple query -> DuckDuckGo") {
        std::wstring result = NormalizeInputToUrl(L"hello world");
        REQUIRE(result == L"https://duckduckgo.com/?q=hello+world");
    }
    SECTION("Query with special chars") {
        std::wstring result = NormalizeInputToUrl(L"c++ programming");
        REQUIRE(result == L"https://duckduckgo.com/?q=c%2B%2B+programming");
    }
    SECTION("Query with multiple spaces preserves them") {
        std::wstring result = NormalizeInputToUrl(L"  multiple   spaces  ");
        REQUIRE(result == L"https://duckduckgo.com/?q=++multiple+++spaces++");
    }
}

TEST_CASE("NormalizeInputToUrl - edge cases", "[TabManager][NormalizeInputToUrl]") {
    SECTION("Empty string -> DuckDuckGo") {
        std::wstring result = NormalizeInputToUrl(L"");
        REQUIRE(result == L"https://duckduckgo.com/?q=");
    }
    SECTION("Only spaces -> DuckDuckGo") {
        std::wstring result = NormalizeInputToUrl(L"   ");
        REQUIRE(result == L"https://duckduckgo.com/?q=+++");
    }
    SECTION("No dot but no space -> treated as domain (localhost already handled)") {
        std::wstring result = NormalizeInputToUrl(L"myhost");
        REQUIRE(result == L"https://duckduckgo.com/?q=myhost");
    }
    SECTION("IP address -> treated as domain") {
        std::wstring result = NormalizeInputToUrl(L"192.168.1.1");
        REQUIRE(result == L"https://192.168.1.1");
    }
    SECTION("IP with port -> treated as domain") {
        std::wstring result = NormalizeInputToUrl(L"192.168.1.1:8080");
        REQUIRE(result == L"https://192.168.1.1:8080");
    }
}