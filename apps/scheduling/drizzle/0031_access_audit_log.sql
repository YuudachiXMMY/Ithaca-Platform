CREATE TABLE "access_audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"target_user_id" text NOT NULL,
	"action" text NOT NULL,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_access_audit_log_tenant_created" ON "access_audit_log" USING btree ("tenant_id","created_at");
--> statement-breakpoint

-- RLS（跟随迁移 0026/0030 的既有模式）：access_audit_log 带 tenant_id，必须和其它租户表一样开
-- RLS，否则 tests/rls.test.ts 的完整性检查会红。不需要回填——这是一张全新的日志表，没有"迁移前
--就该有历史记录"的概念。
ALTER TABLE "access_audit_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "access_audit_log"
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));