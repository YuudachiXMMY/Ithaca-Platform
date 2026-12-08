CREATE TABLE "admin_capability" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"user_id" text NOT NULL,
	"capability" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_admin_capability_tenant_user_cap" ON "admin_capability" USING btree ("tenant_id","user_id","capability");--> statement-breakpoint
CREATE INDEX "idx_admin_capability_tenant_user" ON "admin_capability" USING btree ("tenant_id","user_id");
--> statement-breakpoint

-- RLS (跟随迁移 0026 的既有模式，docs/adr/0003-tenant-isolation-rls-enabled.md)：admin_capability
-- 带 tenant_id，必须和其它 20 张租户表一样开 RLS，否则 tests/rls.test.ts 的"每张带 tenant_id
-- 的表都必须有 RLS"完整性检查会红。GRANT 不需要重复——0026 的 ALTER DEFAULT PRIVILEGES 已经让
-- app_rt 对任何新建的表自动可读写。
ALTER TABLE "admin_capability" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "admin_capability"
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));