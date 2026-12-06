import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ApplicationCard } from "./ApplicationCard";
import type { PortalApplication } from "@/types/nis";

const mockOidcApp: PortalApplication = {
  id: 1,
  name: "Passport Issuance Portal (OIDC Simulator)",
  acronym: "PIAP-SIM",
  slug: "nis-passport-issuance-sim",
  description: "OIDC federated test application verifying real Keycloak SSO.",
  logo_url: null,
  category: { id: 1, slug: "identity-management", name: "Identity Management", icon: "Fingerprint" },
  application_url: "http://localhost:4101",
  integration_method: "oidc",
  auth_protocol: "oidc",
  operational_status: "operational",
  sso_enabled: true,
  is_simulator: true,
  last_health_check_at: "2026-12-06T08:00:00Z",
  last_response_time_ms: 14,
  is_favourite: false,
};

describe("ApplicationCard", () => {
  it("renders operational latency, SSO Ready indicator, simulator disclosure, and fires launch/favourite callbacks", () => {
    const onLaunch = vi.fn();
    const onToggleFavourite = vi.fn();

    render(
      <ApplicationCard
        application={mockOidcApp}
        onLaunch={onLaunch}
        onToggleFavourite={onToggleFavourite}
      />
    );

    expect(screen.getByText("PIAP-SIM")).toBeInTheDocument();
    expect(screen.getByText("Simulator")).toBeInTheDocument();
    expect(screen.getByText(/Operational/)).toBeInTheDocument();
    expect(screen.getByText("(14ms)")).toBeInTheDocument();
    expect(screen.getByText("SSO Ready")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Access Application/i }));
    expect(onLaunch).toHaveBeenCalledWith(mockOidcApp);

    fireEvent.click(screen.getByRole("button", { name: /Add Passport Issuance Portal/i }));
    expect(onToggleFavourite).toHaveBeenCalledWith(mockOidcApp);
  });

  it("honestly displays Separate Login when sso_enabled is false", () => {
    render(
      <ApplicationCard
        application={{ ...mockOidcApp, sso_enabled: false, is_simulator: false, operational_status: "integration_pending" }}
        onLaunch={vi.fn()}
        onToggleFavourite={vi.fn()}
      />
    );

    expect(screen.getByText("Separate Login")).toBeInTheDocument();
    expect(screen.getByText("Integration Pending")).toBeInTheDocument();
    expect(screen.queryByText("Simulator")).not.toBeInTheDocument();
  });
});
