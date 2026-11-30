#include "catch.hpp"

#include <string>
#include <string_view>
#include <unordered_set>
#include <shared_mutex>
#include <algorithm>
#include <cwctype>

namespace {

static std::wstring ExtractHost(std::wstring_view url) {
    auto schemeEnd = url.find(L"://");
    size_t hostStart = (schemeEnd != std::wstring_view::npos) ? schemeEnd + 3 : 0;

    // Special handling for file:// URLs - extract drive letter
    if (url.substr(0, 5) == L"file:") {
        // file:///C:/path -> "c:/"
        size_t pathStart = url.find(L'/', hostStart);
        if (pathStart != std::wstring_view::npos && pathStart + 3 < url.size()) {
            std::wstring host(url.substr(pathStart + 1, 3).data(), 3);
            std::transform(host.begin(), host.end(), host.begin(),
                           [](wchar_t c) { return static_cast<wchar_t>(std::towlower(c)); });
            return host;
        }
    }

    size_t hostEnd = url.find_first_of(L":/?#", hostStart);
    std::wstring host(url.substr(hostStart, hostEnd - hostStart));
    std::transform(host.begin(), host.end(), host.begin(),
                   [](wchar_t c) { return static_cast<wchar_t>(std::towlower(c)); });
    return host;
}

class TestAdBlocker {
public:
    TestAdBlocker() {
        blockedDomains_ = {
            L"doubleclick.net",
            L"googlesyndication.com",
            L"googleadservices.com",
            L"adservice.google.com",
            L"pagead2.googlesyndication.com",
            L"googletagmanager.com",
            L"google-analytics.com",
            L"analytics.google.com",
            L"ads.facebook.com",
            L"connect.facebook.net",
            L"ads.twitter.com",
            L"ads-api.twitter.com",
            L"adnxs.com",
            L"adsrvr.org",
            L"advertising.com",
            L"amazon-adsystem.com",
            L"criteo.com",
            L"criteo.net",
            L"outbrain.com",
            L"taboola.com",
            L"pubmatic.com",
            L"rubiconproject.com",
            L"openx.net",
            L"casalemedia.com",
            L"scorecardresearch.com",
            L"quantserve.com",
            L"hotjar.com",
            L"mixpanel.com",
            L"segment.io",
            L"segment.com",
            L"zedo.com",
            L"popads.net",
            L"propellerads.com",
            L"adroll.com",
            L"smartadserver.com",
            L"serving-sys.com",
            L"yieldmo.com",
            L"moatads.com",
            L"demdex.net",
            L"omtrdc.net",
            L"krxd.net",
            L"bluekai.com"
        };
    }

    bool IsEnabled() const noexcept { return enabled_; }
    void SetEnabled(bool enabled) noexcept { enabled_ = enabled; }
    void Toggle() noexcept { enabled_ = !enabled_; }

    bool ShouldBlock(std::wstring_view url) const {
        if (!IsEnabled()) return false;
        std::wstring host = ExtractHost(url);
        if (host.empty()) return false;

        std::shared_lock lock(mutex_);
        std::wstring_view current = host;
        while (!current.empty()) {
            if (blockedDomains_.contains(std::wstring(current))) {
                return true;
            }
            auto dot = current.find(L'.');
            if (dot == std::wstring_view::npos) break;
            current.remove_prefix(dot + 1);
        }
        return false;
    }

    size_t RuleCount() const noexcept {
        std::shared_lock lock(mutex_);
        return blockedDomains_.size();
    }

    size_t AddCustomDomain(const std::wstring& domain) {
        std::unique_lock lock(mutex_);
        std::wstring wdomain = domain;
        std::transform(wdomain.begin(), wdomain.end(), wdomain.begin(),
                       [](wchar_t c) { return static_cast<wchar_t>(std::towlower(c)); });
        if (blockedDomains_.insert(std::move(wdomain)).second) return 1;
        return 0;
    }

private:
    mutable std::shared_mutex mutex_;
    std::unordered_set<std::wstring> blockedDomains_;
    bool enabled_ = true;
};

} // namespace

TEST_CASE("ExtractHost - URL parsing", "[AdBlocker][ExtractHost]") {
    SECTION("HTTPS URL") {
        std::wstring host = ExtractHost(L"https://example.com/path");
        REQUIRE(host == L"example.com");
    }
    SECTION("HTTP URL") {
        std::wstring host = ExtractHost(L"http://example.com");
        REQUIRE(host == L"example.com");
    }
    SECTION("URL with port") {
        std::wstring host = ExtractHost(L"https://example.com:8080/path");
        REQUIRE(host == L"example.com");
    }
    SECTION("URL with query") {
        std::wstring host = ExtractHost(L"https://example.com?foo=bar");
        REQUIRE(host == L"example.com");
    }
    SECTION("URL with fragment") {
        std::wstring host = ExtractHost(L"https://example.com#section");
        REQUIRE(host == L"example.com");
    }
    SECTION("Subdomain") {
        std::wstring host = ExtractHost(L"https://sub.example.com");
        REQUIRE(host == L"sub.example.com");
    }
    SECTION("Multiple subdomains") {
        std::wstring host = ExtractHost(L"https://a.b.c.example.com");
        REQUIRE(host == L"a.b.c.example.com");
    }
    SECTION("No scheme") {
        std::wstring host = ExtractHost(L"example.com/path");
        REQUIRE(host == L"example.com");
    }
    SECTION("Empty URL") {
        std::wstring host = ExtractHost(L"");
        REQUIRE(host.empty());
    }
    SECTION("File URL") {
        std::wstring host = ExtractHost(L"file:///C:/test.html");
        REQUIRE(host == L"c:/");
    }
}

TEST_CASE("AdBlocker - built-in blocklist", "[AdBlocker][ShouldBlock]") {
    TestAdBlocker blocker;

    SECTION("Direct match") {
        REQUIRE(blocker.ShouldBlock(L"https://doubleclick.net/ads"));
        REQUIRE(blocker.ShouldBlock(L"https://googlesyndication.com/pagead/ads"));
        REQUIRE(blocker.ShouldBlock(L"https://ads.facebook.com/iframe"));
    }

    SECTION("Subdomain match") {
        REQUIRE(blocker.ShouldBlock(L"https://sub.doubleclick.net/ads"));
        REQUIRE(blocker.ShouldBlock(L"https://pagead2.googlesyndication.com/pagead"));
        REQUIRE(blocker.ShouldBlock(L"https://www.google-analytics.com/collect"));
        REQUIRE(blocker.ShouldBlock(L"https://analytics.google.com/g/collect"));
        REQUIRE(blocker.ShouldBlock(L"https://ads.twitter.com/i/adsct"));
    }

    SECTION("Deep subdomain match") {
        REQUIRE(blocker.ShouldBlock(L"https://a.b.c.doubleclick.net/ads"));
        REQUIRE(blocker.ShouldBlock(L"https://static.ads.facebook.com/iframe"));
    }

    SECTION("Non-blocked domains") {
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://example.com"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://github.com"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://www.google.com"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://microsoft.com"));
    }

    SECTION("Case insensitive") {
        REQUIRE(blocker.ShouldBlock(L"https://DOUBLECLICK.NET/ads"));
        REQUIRE(blocker.ShouldBlock(L"https://GoogleSyndication.com/pagead"));
        REQUIRE(blocker.ShouldBlock(L"https://Ads.Facebook.com/iframe"));
    }

    SECTION("URL with path and query") {
        REQUIRE(blocker.ShouldBlock(L"https://doubleclick.net/ads?client=test&slot=1"));
        REQUIRE(blocker.ShouldBlock(L"https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"));
    }
}

TEST_CASE("AdBlocker - disabled state", "[AdBlocker][ShouldBlock]") {
    TestAdBlocker blocker;
    blocker.SetEnabled(false);

    SECTION("All URLs pass when disabled") {
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://doubleclick.net/ads"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://googlesyndication.com/pagead/ads"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://ads.facebook.com/iframe"));
    }

    SECTION("Re-enable works") {
        blocker.SetEnabled(true);
        REQUIRE(blocker.ShouldBlock(L"https://doubleclick.net/ads"));
    }
}

TEST_CASE("AdBlocker - Toggle", "[AdBlocker][Toggle]") {
    TestAdBlocker blocker;
    REQUIRE(blocker.IsEnabled() == true);

    blocker.Toggle();
    REQUIRE(blocker.IsEnabled() == false);
    REQUIRE_FALSE(blocker.ShouldBlock(L"https://doubleclick.net/ads"));

    blocker.Toggle();
    REQUIRE(blocker.IsEnabled() == true);
    REQUIRE(blocker.ShouldBlock(L"https://doubleclick.net/ads"));
}

TEST_CASE("AdBlocker - RuleCount", "[AdBlocker][RuleCount]") {
    TestAdBlocker blocker;
    REQUIRE(blocker.RuleCount() == 42); // 42 built-in domains
}

TEST_CASE("AdBlocker - Custom domains", "[AdBlocker][AddCustomDomain]") {
    TestAdBlocker blocker;
    size_t initialCount = blocker.RuleCount();

    SECTION("Add new domain") {
        size_t added = blocker.AddCustomDomain(L"customads.example.com");
        REQUIRE(added == 1);
        REQUIRE(blocker.RuleCount() == initialCount + 1);
        REQUIRE(blocker.ShouldBlock(L"https://customads.example.com/banner"));
    }

    SECTION("Add duplicate domain") {
        blocker.AddCustomDomain(L"customads.example.com");
        size_t added = blocker.AddCustomDomain(L"customads.example.com");
        REQUIRE(added == 0);
        REQUIRE(blocker.RuleCount() == initialCount + 1);
    }

    SECTION("Case insensitive add") {
        blocker.AddCustomDomain(L"CustomAds.Example.COM");
        REQUIRE(blocker.ShouldBlock(L"https://customads.example.com/banner"));
        REQUIRE(blocker.ShouldBlock(L"https://CUSTOMADS.EXAMPLE.COM/banner"));
    }
}

TEST_CASE("AdBlocker - Edge cases", "[AdBlocker][EdgeCases]") {
    TestAdBlocker blocker;

    SECTION("Empty URL") {
        REQUIRE_FALSE(blocker.ShouldBlock(L""));
    }

    SECTION("URL without host") {
        REQUIRE_FALSE(blocker.ShouldBlock(L"about:blank"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"data:text/html,<html></html>"));
    }

    SECTION("Localhost") {
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://localhost:3000"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://127.0.0.1"));
    }

    SECTION("IP address") {
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://192.168.1.1"));
        REQUIRE_FALSE(blocker.ShouldBlock(L"https://192.168.1.1:8080"));
    }

    SECTION("Subdomain of blocked parent but not exact") {
        REQUIRE(blocker.ShouldBlock(L"https://evil.doubleclick.net")); // parent blocked
    }
}