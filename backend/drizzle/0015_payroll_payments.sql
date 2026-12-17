CREATE TABLE "payroll_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tutor_id" uuid NOT NULL,
	"period" varchar(7) NOT NULL,
	"paid_amount" numeric(12, 2) NOT NULL,
	"paid_on" date NOT NULL,
	"recorded_by" uuid NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	CONSTRAINT "payroll_payments_period_check" CHECK ("payroll_payments"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "payroll_payments_paid_amount_check" CHECK ("payroll_payments"."paid_amount" >= 0),
	CONSTRAINT "payroll_payments_cancel_pair_check" CHECK (("payroll_payments"."cancelled_at" IS NULL) = ("payroll_payments"."cancelled_by" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "payroll_payments" ADD CONSTRAINT "payroll_payments_tutor_id_tutors_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."tutors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_payments" ADD CONSTRAINT "payroll_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_payments" ADD CONSTRAINT "payroll_payments_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_payments_active_key" ON "payroll_payments" USING btree ("tutor_id","period") WHERE "payroll_payments"."cancelled_at" IS NULL;--> statement-breakpoint
CREATE INDEX "payroll_payments_period_idx" ON "payroll_payments" USING btree ("period");