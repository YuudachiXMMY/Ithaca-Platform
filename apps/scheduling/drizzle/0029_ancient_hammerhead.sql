-- 安全审查提醒(非本迁移的 bug，留给以后用到这两个新枚举值的迁移看):Drizzle 的 migrator 把全部待
-- 执行的迁移文件打包进同一个事务，而 Postgres 不允许在"刚 ADD VALUE 的那个事务"里就使用该新值
-- (DML/DEFAULT/CHECK 等)。本迁移现在只是 ADD VALUE，不受影响；但如果以后某个迁移要用
-- 'note_shared'/'report_published'(比如回填 UPDATE)，必须确保它不会和本迁移在同一次 `migrate`
-- 批次里一起从零执行——这在本仓库是真实场景:CI/新环境是从零库按顺序整批跑完所有迁移。
ALTER TYPE "public"."notification_type" ADD VALUE 'note_shared';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'report_published';