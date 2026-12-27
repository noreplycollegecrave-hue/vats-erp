CREATE SCHEMA "core";
--> statement-breakpoint
CREATE SCHEMA "identity";
--> statement-breakpoint
CREATE SCHEMA "audit";
--> statement-breakpoint
CREATE SCHEMA "jobs";
--> statement-breakpoint
CREATE TABLE "core"."branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"branch_code" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_core_branches_company_id_id" UNIQUE("company_id","id"),
	CONSTRAINT "chk_core_branches_status" CHECK ("core"."branches"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "core"."companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_code" text NOT NULL,
	"legal_name" text NOT NULL,
	"display_name" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_core_companies_status" CHECK ("core"."companies"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "core"."plants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"branch_id" uuid,
	"plant_code" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_core_plants_company_id_id" UNIQUE("company_id","id"),
	CONSTRAINT "chk_core_plants_status" CHECK ("core"."plants"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "core"."system_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"setting_key" text NOT NULL,
	"setting_value" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identity"."company_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_identity_memberships_company_id_id" UNIQUE("company_id","id"),
	CONSTRAINT "chk_identity_memberships_status" CHECK ("identity"."company_memberships"."status" IN ('active', 'inactive', 'suspended'))
);
--> statement-breakpoint
CREATE TABLE "identity"."permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"permission_code" text NOT NULL,
	"module" text NOT NULL,
	"action" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identity"."role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identity"."roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"role_code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_identity_roles_company_id_id" UNIQUE("company_id","id"),
	CONSTRAINT "chk_identity_roles_status" CHECK ("identity"."roles"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "identity"."user_role_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"plant_id" uuid,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_ura_validity_period" CHECK ("identity"."user_role_assignments"."valid_until" IS NULL OR "identity"."user_role_assignments"."valid_until" > "identity"."user_role_assignments"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "identity"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"normalized_email" text NOT NULL,
	"display_name" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_users_status" CHECK ("identity"."users"."status" IN ('active', 'inactive', 'suspended'))
);
--> statement-breakpoint
CREATE TABLE "audit"."audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"actor_user_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"request_id" text NOT NULL,
	"outcome" text NOT NULL,
	"safe_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_audit_logs_outcome" CHECK ("audit"."audit_logs"."outcome" IN ('success', 'denied', 'failure'))
);
--> statement-breakpoint
CREATE TABLE "jobs"."verification_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idempotency_key" text NOT NULL,
	"job_id" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'completed' NOT NULL,
	"executed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_jobs_verification_status" CHECK ("jobs"."verification_executions"."status" IN ('completed', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "jobs"."worker_heartbeats" (
	"worker_id" text PRIMARY KEY NOT NULL,
	"worker_type" text NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	CONSTRAINT "chk_jobs_worker_heartbeats_status" CHECK ("jobs"."worker_heartbeats"."status" IN ('running', 'stopping', 'stopped', 'error'))
);
--> statement-breakpoint
ALTER TABLE "core"."branches" ADD CONSTRAINT "branches_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."plants" ADD CONSTRAINT "plants_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."plants" ADD CONSTRAINT "fk_core_plants_company_branch" FOREIGN KEY ("company_id","branch_id") REFERENCES "core"."branches"("company_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."system_settings" ADD CONSTRAINT "system_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."company_memberships" ADD CONSTRAINT "company_memberships_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."company_memberships" ADD CONSTRAINT "company_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "identity"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "identity"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."roles" ADD CONSTRAINT "roles_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."user_role_assignments" ADD CONSTRAINT "user_role_assignments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."user_role_assignments" ADD CONSTRAINT "fk_identity_ura_company_membership" FOREIGN KEY ("company_id","membership_id") REFERENCES "identity"."company_memberships"("company_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."user_role_assignments" ADD CONSTRAINT "fk_identity_ura_company_role" FOREIGN KEY ("company_id","role_id") REFERENCES "identity"."roles"("company_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."user_role_assignments" ADD CONSTRAINT "fk_identity_ura_company_plant" FOREIGN KEY ("company_id","plant_id") REFERENCES "core"."plants"("company_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit"."audit_logs" ADD CONSTRAINT "audit_logs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit"."audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_core_branches_company_branch_code" ON "core"."branches" USING btree ("company_id","branch_code");--> statement-breakpoint
CREATE INDEX "idx_core_branches_company_id" ON "core"."branches" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_core_companies_company_code" ON "core"."companies" USING btree ("company_code");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_core_plants_company_plant_code" ON "core"."plants" USING btree ("company_id","plant_code");--> statement-breakpoint
CREATE INDEX "idx_core_plants_company_id" ON "core"."plants" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_core_system_settings_company_key" ON "core"."system_settings" USING btree ("company_id","setting_key");--> statement-breakpoint
CREATE INDEX "idx_core_system_settings_company_id" ON "core"."system_settings" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_memberships_company_user" ON "identity"."company_memberships" USING btree ("company_id","user_id");--> statement-breakpoint
CREATE INDEX "idx_identity_memberships_user_id" ON "identity"."company_memberships" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_permissions_code" ON "identity"."permissions" USING btree ("permission_code");--> statement-breakpoint
CREATE INDEX "idx_identity_permissions_module" ON "identity"."permissions" USING btree ("module");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_role_permissions_role_perm" ON "identity"."role_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE INDEX "idx_identity_role_permissions_permission_id" ON "identity"."role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_roles_company_role_code" ON "identity"."roles" USING btree ("company_id","role_code");--> statement-breakpoint
CREATE INDEX "idx_identity_roles_company_id" ON "identity"."roles" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_ura_company_scope_null_plant" ON "identity"."user_role_assignments" USING btree ("company_id","membership_id","role_id") WHERE "identity"."user_role_assignments"."plant_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_ura_company_scope_plant" ON "identity"."user_role_assignments" USING btree ("company_id","membership_id","role_id","plant_id") WHERE "identity"."user_role_assignments"."plant_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_identity_ura_membership_id" ON "identity"."user_role_assignments" USING btree ("membership_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_users_normalized_email" ON "identity"."users" USING btree ("normalized_email");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_company_created_at" ON "audit"."audit_logs" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_request_id" ON "audit"."audit_logs" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_entity" ON "audit"."audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_jobs_verification_idempotency_key" ON "jobs"."verification_executions" USING btree ("idempotency_key");