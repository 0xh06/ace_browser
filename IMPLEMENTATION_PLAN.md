# Chrome-like Feature Implementation Plan

## Overview
Implement Chrome-inspired UI enhancements that significantly improve the user experience while maintaining the custom dark theme aesthetic.

---

## Phase 1: Tab Close Button Animation (HIGH IMPACT)

**Chrome Feature**: When closing a tab, the close button scales with a subtle bounce effect, and the tab smoothly shrinks and fades out.

### Current State
- Close button changes to accent color on hover
- No animation on close
- Tab disappears instantly

### Implementation Plan

1. **Add animation state tracking** in `BrowserWindow.hpp`:
   ```cpp
   struct TabAnimationState {
       int tabIndex = -1;
       float progress = 0.0f;  // 0 = opening, 1 = closing
       RECT originalRect;
       bool isValid = false;
   };
   std::vector<TabAnimationState> closingTabs_;
   ```

2. **Create close animation handler** in `BrowserWindow.cpp`:
   - On close button click, set `closingTabs_` animation state
   - Use `SetTimer` for 60Hz animation updates
   - Animate: scale (1.0 -> 0.8), alpha fade, translate slightly upward

3. **Update render code** around line 2671:
   ```cpp
   // Check if this tab is closing
   auto animIt = std::find_if(closingTabs_.begin(), closingTabs_.end(),
       [&](const TabAnimationState& a) { return a.tabIndex == i; });
   if (animIt != closingTabs_.end()) {
       float progress = animIt->progress;
       float scale = 1.0f - (progress * 0.2f);  // shrink to 80%
       float alpha = 1.0f - progress;  // fade out
       
       // Apply transformations
       int w = static_cast<int>((tr.right - tr.left) * scale);
       int h = static_cast<int>((tr.bottom - tr.top) * scale);
       int cx = (tr.left + tr.right) / 2;
       int cy = (tr.top + tr.bottom) / 2;
       RECT animRc = {cx - w/2, cy - h/2, cx + w/2, cy + h/2};
       
       // Use a fade color with alpha
       COLORREF fadeCol = alpha < 0.5f ? theme.colors.bgBase : 
                         LerpColor(theme.colors.bgBase, theme.colors.accent, alpha);
       HBRUSH b = CreateSolidBrush(fadeCol);
       // ... draw with animation rect and fade
   }
   ```

4. **Clean up completed animations**:
   - Timer callback checks progress > 1.0f, removes from vector
   - Calls actual `CloseTab()` after animation completes

---

## Phase 2: Tab Hover Elevation Shadow (MEDIUM IMPACT)

**Chrome Feature**: Hovered tabs get a subtle drop shadow/elevation effect.

### Implementation Plan

1. **Add hover elevation state** in render loop:
   ```cpp
   if (isHover) {
       // Draw elevation shadow
       HPEN shadowPen = CreatePen(PS_SOLID, 1, RGB(0, 0, 0, 32));  // 12.5% opacity
       HGDIOBJ oldPen = SelectObject(hdc, shadowPen);
       // Shadow offset by 1-2px
       MoveToEx(hdc, tr.left + 2, tr.top + 2, nullptr);
       LineTo(hdc, tr.right + 2, tr.top + 2);
       // ... more shadow lines or use a pre-rendered shadow bitmap
       SelectObject(hdc, oldPen);
       DeleteObject(shadowPen);
   }
   ```

2. **Alternative**: Use a semi-transparent rounded rectangle as shadow:
   ```cpp
   RECT shadowRc = {tr.left + 2, tr.top + 2, tr.right + 2, tr.bottom + 2};
   HBRUSH shadowBrush = CreateSolidBrush(RGB(0, 0, 0));  // Will need alpha blending
   // RoundRect with alpha-blended brush
   ```

---

## Phase 3: Visual Loading Progress Indicator (HIGH IMPACT)

**Chrome Feature**: A colored progress bar animates at the top of the window while pages load.

### Implementation Plan

1. **Add progress tracking** in `TabManager.hpp`:
   ```cpp
   float loadProgress = 0.0f;  // 0-100%
   std::wstring statusText;
   ```

2. **Update on navigation events** in `TabManager.cpp`:
   - On `NavigationStarting`: `loadProgress = 0.0f`
   - On `NavigationProgress`: update from event args
   - On `LoadCompleted`: `loadProgress = 1.0f`
   - On `LoadFailed`: `loadProgress = 0.0f`

3. **Draw progress bar** in `PaintChrome()` at top:
   ```cpp
   int progressBarHeight = Scale(2);
   int progWidth = static_cast<int>(loadProgress * (rc.right - rc.left));
   RECT progRc = {rc.left, rc.top, rc.left + progWidth, rc.top + progressBarHeight};
   HBRUSH progBrush = CreateSolidBrush(theme.colors.accent);
   FillRect(hdc, &progRc, progBrush);
   DeleteObject(progBrush);
   ```

---

## Phase 4: Tab Audio Playing Indicator (LOW IMPACT)

**Chrome Feature**: A small speaker icon appears on tabs that are playing audio.

### Implementation Plan

1. **Add audio detection** in `TabManager.cpp`:
   - Listen for `CoreWebView2AudioEventType` events
   - Set `tab->hasAudio = true/false`

2. **Draw speaker icon** next to close button when audio is playing:
   ```cpp
   if (tabs[i]->hasAudio) {
       RECT audioRc = {tr.right - Scale(20), tr.top + Scale(4),
                         tr.right - Scale(4), tr.top + Scale(20)};
       DrawLineIcon(hdc, LineIcon::Speaker, audioRc, theme.colors.warning, 1);
   }
   ```

---

## Phase 5: Enhanced Tab Context Menu (MEDIUM IMPACT)

**Chrome Feature**: Right-click on tab shows rich context menu with:
- Mute site
- Pin tab
- Add to bookmark bar
- Open in new window
- Discard tab
- Close tabs to the right
- Close other tabs
- Reopen closed tab

### Implementation Plan

1. **Track tab right-click** in `WM_CONTEXTMENU` handler:
   ```cpp
   if (hitTabIdx >= 0 && hitTabIdx != activeIdx) {
       ShowTabContextMenu(hitTabIdx);
   }
   ```

2. **Create popup menu** with `CreatePopupMenu()`:
   ```cpp
  HMENU hMenu = CreatePopupMenu();
   AppendMenuW(hMenu, MF_STRING, IDM_TAB_PIN, L"Épingler cet onglet");
   AppendMenuW(hMenu, MF_STRING, IDM_TAB_MUTE, L"Mute le site");
   AppendMenuW(hMenu, MF_SEPARATOR, 0, nullptr);
   AppendMenuW(hMenu, MF_STRING, IDM_TAB_CLOSE_RIGHT, L"Fermer les onglets à droite");
   ```

3. **Handle menu selection** in `WM_COMMAND`.

---

## Priority Order with Estimated Effort

| Priority | Feature | Effort | Impact |
|----------|---------|--------|--------|
| 1 | Tab Close Button Animation | 2-3 hours | High |
| 2 | Visual Loading Progress Bar | 1-2 hours | High |
| 3 | Tab Hover Elevation Shadow | 1 hour | Medium |
| 4 | Tab Audio Playing Indicator | 2 hours | Low |
| 5 | Enhanced Tab Context Menu | 3-4 hours | Medium |

---

## Implementation Order Recommendation

1. **Start with Loading Progress Bar** - easiest to implement, highest perceived performance impact
2. **Add Close Button Animation** - most visually polished improvement
3. **Add Hover Elevation** - subtle but effective polish
4. **Add Audio Indicator** - relatively simple
5. **Build Context Menu** - more complex, can be done last

---

## Notes

- All animations should use the existing `LerpColor()` helper for smooth color interpolation
- Respect existing DPI scaling with `Scale()` function
- Use `theme.colors` for all visual elements
- Test with both left and top tab positions
- Consider using `SetTimer` for animations instead of busy-wait loops