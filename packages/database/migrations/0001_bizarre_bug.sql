CREATE TABLE "identity"."account_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"invitation_token_hash" text NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identity"."authentication_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"challenge_type" text NOT NULL,
	"challenge_token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_auth_challenges_type" CHECK ("identity"."authentication_challenges"."challenge_type" IN ('mfa_login', 'mfa_setup', 'reauth', 'company_select'))
);
--> statement-breakpoint
CREATE TABLE "identity"."employee_identifiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"employee_code" text NOT NULL,
	"normalized_employee_code" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_emp_id_status" CHECK ("identity"."employee_identifiers"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "identity"."login_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"company_id" uuid,
	"identifier_reference" text NOT NULL,
	"ip_reference" text NOT NULL,
	"outcome" text NOT NULL,
	"failure_category" text,
	"request_id" text NOT NULL,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_login_attempts_outcome" CHECK ("identity"."login_attempts"."outcome" IN ('success', 'failure', 'restricted'))
);
--> statement-breakpoint
CREATE TABLE "identity"."mfa_factors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"factor_type" text DEFAULT 'totp' NOT NULL,
	"encrypted_secret" text NOT NULL,
	"encryption_key_version" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"verified_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"last_accepted_time_step" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_mfa_factors_type" CHECK ("identity"."mfa_factors"."factor_type" IN ('totp')),
	CONSTRAINT "chk_identity_mfa_factors_status" CHECK ("identity"."mfa_factors"."status" IN ('pending', 'active', 'disabled'))
);
--> statement-breakpoint
CREATE TABLE "identity"."mfa_recovery_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identity"."password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identity"."security_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"company_id" uuid,
	"event_type" text NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"request_id" text NOT NULL,
	"safe_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_security_events_severity" CHECK ("identity"."security_events"."severity" IN ('info', 'warning', 'high'))
);
--> statement-breakpoint
CREATE TABLE "identity"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"active_company_id" uuid,
	"session_token_hash" text NOT NULL,
	"csrf_token_hash" text NOT NULL,
	"authentication_level" text DEFAULT 'password' NOT NULL,
	"credential_version" integer DEFAULT 1 NOT NULL,
	"device_label" text DEFAULT 'Unknown Device' NOT NULL,
	"browser_family" text DEFAULT 'Unknown Browser' NOT NULL,
	"operating_system" text DEFAULT 'Unknown OS' NOT NULL,
	"ip_address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"authenticated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"idle_expires_at" timestamp with time zone NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revocation_reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_sessions_auth_level" CHECK ("identity"."sessions"."authentication_level" IN ('partial_company_select', 'password', 'mfa'))
);
--> statement-breakpoint
CREATE TABLE "identity"."user_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"password_hash" text NOT NULL,
	"password_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"credential_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_identity_user_credentials_version" CHECK ("identity"."user_credentials"."credential_version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "identity"."users" DROP CONSTRAINT "chk_identity_users_status";--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "email_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "last_login_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "locked_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "failed_login_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "credentials_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "mfa_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."account_invitations" ADD CONSTRAINT "account_invitations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."account_invitations" ADD CONSTRAINT "account_invitations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."account_invitations" ADD CONSTRAINT "account_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."account_invitations" ADD CONSTRAINT "fk_identity_invitations_company_membership" FOREIGN KEY ("company_id","membership_id") REFERENCES "identity"."company_memberships"("company_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."authentication_challenges" ADD CONSTRAINT "authentication_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."employee_identifiers" ADD CONSTRAINT "employee_identifiers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."employee_identifiers" ADD CONSTRAINT "fk_identity_emp_id_company_membership" FOREIGN KEY ("company_id","membership_id") REFERENCES "identity"."company_memberships"("company_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."login_attempts" ADD CONSTRAINT "login_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."login_attempts" ADD CONSTRAINT "login_attempts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."mfa_factors" ADD CONSTRAINT "mfa_factors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."mfa_recovery_codes" ADD CONSTRAINT "mfa_recovery_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."security_events" ADD CONSTRAINT "security_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."security_events" ADD CONSTRAINT "security_events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."sessions" ADD CONSTRAINT "sessions_active_company_id_companies_id_fk" FOREIGN KEY ("active_company_id") REFERENCES "core"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."user_credentials" ADD CONSTRAINT "user_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_invitations_token_hash" ON "identity"."account_invitations" USING btree ("invitation_token_hash");--> statement-breakpoint
CREATE INDEX "idx_identity_invitations_user_company" ON "identity"."account_invitations" USING btree ("user_id","company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_auth_challenges_token_hash" ON "identity"."authentication_challenges" USING btree ("challenge_token_hash");--> statement-breakpoint
CREATE INDEX "idx_identity_auth_challenges_user_type" ON "identity"."authentication_challenges" USING btree ("user_id","challenge_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_emp_id_company_code" ON "identity"."employee_identifiers" USING btree ("company_id","normalized_employee_code");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_emp_id_membership" ON "identity"."employee_identifiers" USING btree ("membership_id");--> statement-breakpoint
CREATE INDEX "idx_identity_login_attempts_user_time" ON "identity"."login_attempts" USING btree ("user_id","attempted_at");--> statement-breakpoint
CREATE INDEX "idx_identity_login_attempts_ip_time" ON "identity"."login_attempts" USING btree ("ip_reference","attempted_at");--> statement-breakpoint
CREATE INDEX "idx_identity_mfa_factors_user_status" ON "identity"."mfa_factors" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "idx_identity_mfa_recovery_user_id" ON "identity"."mfa_recovery_codes" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_pwd_reset_token_hash" ON "identity"."password_reset_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "idx_identity_pwd_reset_user_id" ON "identity"."password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_identity_security_events_user_time" ON "identity"."security_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_identity_security_events_company_time" ON "identity"."security_events" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_sessions_token_hash" ON "identity"."sessions" USING btree ("session_token_hash");--> statement-breakpoint
CREATE INDEX "idx_identity_sessions_user_active" ON "identity"."sessions" USING btree ("user_id","revoked_at");--> statement-breakpoint
CREATE INDEX "idx_identity_sessions_expires" ON "identity"."sessions" USING btree ("absolute_expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_identity_user_credentials_user_id" ON "identity"."user_credentials" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "identity"."users" ADD CONSTRAINT "chk_identity_users_status" CHECK ("identity"."users"."status" IN ('invited', 'active', 'inactive', 'suspended', 'disabled'));