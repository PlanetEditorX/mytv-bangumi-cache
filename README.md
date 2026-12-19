# mytv-bangumi-cache

mytv-node 的 Bangumi 番剧镜像。GitHub Actions 每天拉取一次；App 优先读 jsDelivr / raw 镜像，失败后再走 ECH 直连。

- `data/calendar.json`：`https://api.bgm.tv/calendar` 原样响应
- `data/broadcast-rules.json`：`id -> {startMillis, days}`，来自 bangumi-data 的播出规则
- `data/rank.json`：动画排行榜前 200 名（`/v0/subjects?type=2&sort=rank`）
- `data/year-<年份>-heat.json` / `-score.json`：每年热度/评分前 60 部（2015 至今）
- `data/before-2018-heat.json` / `-score.json`：「更早」筛选（2018 年前）前 60 部

镜像只覆盖前几页；超出范围时 App 自动回退线上接口。
