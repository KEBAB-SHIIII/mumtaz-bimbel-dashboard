CREATE INDEX "anomaly_flags_related_session_idx" ON "anomaly_flags" USING btree ("related_lesson_session_id") WHERE "anomaly_flags"."related_lesson_session_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "lesson_sessions_status_date_idx" ON "lesson_sessions" USING btree ("status","lesson_date");--> statement-breakpoint
CREATE INDEX "lesson_sessions_date_submitted_id_idx" ON "lesson_sessions" USING btree ("lesson_date" DESC NULLS LAST,"submitted_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE INDEX "lesson_sessions_tutor_date_submitted_idx" ON "lesson_sessions" USING btree ("tutor_id","lesson_date" DESC NULLS LAST,"submitted_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE INDEX "student_grade_audit_student_created_idx" ON "student_grade_audit" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "students_active_full_name_idx" ON "students" USING btree ("is_active","full_name","id");--> statement-breakpoint
CREATE INDEX "users_role_full_name_idx" ON "users" USING btree ("role","full_name","id");