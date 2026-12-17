# 备份数据库与个体卡插画，原照不另备份

> 2026-12-15 · 原照不另备份的决定已由 [ADR 0007](0007-collection-history-and-assets.md) 取代。已收藏原照纳入备份，下文保留旧版依据。

已生成的插画很难通过再次调用模型准确还原。正式环境每日备份数据库和个体卡插画，滚动保留七天，重大版本升级前额外备份。为减少私有照片副本，原照不另备份，丢失后可能无法回看、补卡或重绘。

恢复数据库后应核对备份时间之后发生的删除、撤权及分享撤回，并检查插画对象是否可读。见[第十三轮决策](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/mvp-review-decisions.md)。
