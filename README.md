# mytv-bangumi-cache

mytv-node 的 Bangumi 新番时间表镜像。GitHub Actions 每天拉取：

- `data/calendar.json`：`https://api.bgm.tv/calendar` 原样响应
- `data/broadcast-rules.json`：`id -> {startMillis, days}`，来自 bangumi-data 的播出规则

App 会优先读取 jsDelivr / raw 镜像，失败后再走 ECH 直连。
