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
--> statement-breakpoint

-- BACKFILL（镜像 0023 的 section_teacher 回填手法，同一个 ON CONFLICT DO NOTHING 幂等写法）：
-- 这次迁移上线前就已经是 admin 的账号，默认拿到跟"新建管理员"同一套默认权限(people/schedule/
-- reports，与 src/auth/admin-capabilities.ts 的 DEFAULT_ADMIN_CAPABILITIES 同步手动维护——
-- 改那个常量记得也改这里)。没有这一步，部署当天所有现存的常规管理员会被 M3.3 新加的权限检查点
-- 静默锁出 courses/schedule/reports 三个页面，直到有人去 /dashboard/users/access 手动补授权。
-- 角色匹配逻辑镜像 src/auth/roles.ts 的 isAdminRole + "排除 owner"(与
-- src/auth/admin-capability-gate.ts 的 isCapabilityGated 同一套口径)：member.role 是逗号分隔的
-- 多角色字符串，按逗号拆开、去空白后精确匹配 'admin'，且不包含 'owner'。
INSERT INTO "admin_capability" ("id", "tenant_id", "user_id", "capability", "created_at")
SELECT gen_random_uuid()::text, m.organization_id, m.user_id, cap.capability, now()
FROM "member" m
CROSS JOIN (VALUES ('people'), ('schedule'), ('reports')) AS cap(capability)
WHERE 'admin' = ANY(
  SELECT trim(part) FROM unnest(string_to_array(m.role, ',')) AS part
)
AND NOT ('owner' = ANY(
  SELECT trim(part) FROM unnest(string_to_array(m.role, ',')) AS part
))
ON CONFLICT ("tenant_id", "user_id", "capability") DO NOTHING;