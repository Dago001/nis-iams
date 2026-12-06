import { describe, expect, it } from "vitest";
import { createApplicationSchema, createOfficerSchema, loginSchema, mfaVerifySchema } from "./schemas";

describe("NIS-IAMS Zod Validation Schemas", () => {
  it("validates strictly 5-digit numeric Service No (0-9) and rejects letters, slashes, or wrong lengths", () => {
    expect(
      loginSchema.safeParse({
        service_number: "00412",
        password: "NisOfficer@2026!Pass",
      }).success
    ).toBe(true);

    // Letters / prefixes rejected
    expect(
      loginSchema.safeParse({
        service_number: "NIS/2020/00412",
        password: "NisOfficer@2026!Pass",
      }).success
    ).toBe(false);

    expect(
      loginSchema.safeParse({
        service_number: "AB123",
        password: "NisOfficer@2026!Pass",
      }).success
    ).toBe(false);

    // Too short or too long rejected
    expect(
      loginSchema.safeParse({
        service_number: "0412",
        password: "NisOfficer@2026!Pass",
      }).success
    ).toBe(false);

    expect(
      loginSchema.safeParse({
        service_number: "004123",
        password: "NisOfficer@2026!Pass",
      }).success
    ).toBe(false);

    expect(
      loginSchema.safeParse({
        service_number: "00412",
        password: "short",
      }).success
    ).toBe(false);
  });

  it("validates 6-digit numeric TOTP MFA codes strictly", () => {
    expect(mfaVerifySchema.safeParse({ code: "482910" }).success).toBe(true);
    expect(mfaVerifySchema.safeParse({ code: "48291" }).success).toBe(false);
    expect(mfaVerifySchema.safeParse({ code: "abcdef" }).success).toBe(false);
  });

  it("validates application registry submission payload", () => {
    const valid = createApplicationSchema.safeParse({
      name: "Passport Adjudication Portal",
      acronym: "PIAP",
      description: "Official passport processing and biometric verification platform.",
      category_id: 1,
      application_url: "https://passport.internal.immigration.gov.ng",
      application_type: "web",
      hosting_environment: "on_premise_hq",
      integration_method: "oidc",
      auth_protocol: "oidc",
      application_owner: "Passport Directorate",
      technical_administrator: "ICT Operations",
      support_contact: "passport-ict@immigration.gov.ng",
      deployment_environment: "production",
      sso_enabled: true,
    });
    expect(valid.success).toBe(true);
  });

  it("requires 5-digit Service No and at least one RBAC role when provisioning an officer", () => {
    const missingRole = createOfficerSchema.safeParse({
      service_number: "00999",
      first_name: "Tunde",
      last_name: "Adeyemi",
      email: "t.adeyemi@immigration.gov.ng",
      directorate: "Operations",
      formation: "Abuja Command",
      rank: "SI",
      role_ids: [],
    });
    expect(missingRole.success).toBe(false);

    const alphaSn = createOfficerSchema.safeParse({
      service_number: "A0999",
      first_name: "Tunde",
      last_name: "Adeyemi",
      email: "t.adeyemi@immigration.gov.ng",
      directorate: "Operations",
      formation: "Abuja Command",
      rank: "SI",
      role_ids: [1],
    });
    expect(alphaSn.success).toBe(false);
  });
});
