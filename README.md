# 四格心戰

四扇窗，四個人。用能力打聽、假裝、質疑，猜出對手每扇窗後面是誰。

## 開始玩

**[點這裡直接玩](https://attilas9063.github.io/four-windows/)**

電腦和手機的瀏覽器都能玩，不用安裝。第一次玩建議先看主畫面的「新手教學」。

跟朋友玩：主畫面按「雙人連線」，創建房間，把邀請連結傳給他。

## 檔案

1. `js/game.js`：規則和電腦對手，不碰畫面。
2. `js/art.js`：角色、窗戶、街景，全部是程式畫的 SVG。
3. `js/audio.js`：背景音樂和音效，由程式即時合成。
4. `js/ui.js`：選單和對局畫面。
5. `js/online.js`：雙人連線。使用 PeerJS（MIT 授權，放在 `js/lib`）。
6. `tools/sim.js`：讓電腦互打，檢查平衡。用法：`node tools/sim.js 200`

## 作者

[Attilas](https://attilas9063.github.io)
