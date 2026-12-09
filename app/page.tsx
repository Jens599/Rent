"use client";

import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { useSession } from "next-auth/react";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  FileTextIcon,
  LoaderCircleIcon,
  UsersIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Invoice, Tenant } from "@/lib/types";

type DashboardData = {
  tenants: Tenant[];
  invoices: Invoice[];
};

export default function Page() {
  const { data: session, status } = useSession();
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [currentDate, setCurrentDate] = React.useState<Date | null>(null);

  React.useEffect(() => {
    setCurrentDate(new Date());
  }, []);

  React.useEffect(() => {
    if (status === "loading") return;
    if (status !== "authenticated" || !session?.user?.id) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const userId = encodeURIComponent(session.user.id);

    async function loadDashboard() {
      setLoading(true);
      setError(false);

      try {
        const [tenantsResponse, invoicesResponse] = await Promise.all([
          fetch(`/api/tenants?userId=${userId}`, { signal: controller.signal }),
          fetch(`/api/invoices?userId=${userId}`, { signal: controller.signal }),
        ]);

        if (!tenantsResponse.ok || !invoicesResponse.ok) {
          throw new Error("Unable to load billing status");
        }

        const [tenants, invoices] = await Promise.all([
          tenantsResponse.json() as Promise<Tenant[]>,
          invoicesResponse.json() as Promise<Invoice[]>,
        ]);

        setData({ tenants, invoices });
      } catch (loadError) {
        if (!controller.signal.aborted) {
          console.error("Error loading dashboard:", loadError);
          setError(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadDashboard();
    return () => controller.abort();
  }, [session?.user?.id, status, refreshKey]);

  const periodLabel = currentDate
    ? format(currentDate, "MMMM yyyy")
    : "Current month";
  const periodStart = currentDate
    ? new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)
    : null;
  const nextPeriodStart = currentDate
    ? new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1)
    : null;
  const billedTenantIds = new Set(
    (data?.invoices ?? [])
      .filter((invoice) => {
        const invoiceDate = new Date(invoice.date);
        return (
          periodStart !== null &&
          nextPeriodStart !== null &&
          invoiceDate >= periodStart &&
          invoiceDate < nextPeriodStart
        );
      })
      .map((invoice) => invoice.tenantId),
  );
  const billedCount = data?.tenants.filter((tenant) =>
    billedTenantIds.has(tenant._id),
  ).length;
  const tenantCount = data?.tenants.length ?? 0;
  const remainingCount =
    billedCount === undefined ? 0 : tenantCount - billedCount;

  let heading = "Billing status";
  let description = `Your invoices for ${periodLabel}.`;
  let actionLabel = "Create invoice";
  let actionHref = "/invoice";
  let stateLabel = "";
  let stateIcon = <FileTextIcon aria-hidden="true" className="size-5" />;

  if (currentDate && !loading && !error && tenantCount === 0) {
    heading = "Add your first tenant";
    description =
      "Save a tenant’s rent and details once, then use them each time you bill.";
    actionLabel = "Add tenant";
    actionHref = "/tenants";
    stateLabel = "Setup needed";
    stateIcon = <UsersIcon aria-hidden="true" className="size-5" />;
  } else if (
    currentDate &&
    !loading &&
    !error &&
    tenantCount > 0 &&
    remainingCount === 0
  ) {
    heading = "This month is up to date";
    description = `You’ve created an invoice for every tenant for ${periodLabel}.`;
    actionLabel = "View invoices";
    actionHref = "/invoices";
    stateLabel = "Complete";
    stateIcon = <CheckCircle2Icon aria-hidden="true" className="size-5" />;
  } else if (currentDate && !loading && !error && tenantCount > 0) {
    heading =
      billedCount && billedCount > 0
        ? "Continue this month’s billing"
        : "Create this month’s invoices";
    description =
      billedCount && billedCount > 0
        ? `${remainingCount} ${remainingCount === 1 ? "tenant is" : "tenants are"} still to bill for ${periodLabel}.`
        : `No invoices have been created for ${periodLabel} yet.`;
    actionLabel =
      billedCount && billedCount > 0 ? "Continue billing" : "Create invoice";
    stateLabel = billedCount
      ? `${billedCount} of ${tenantCount} tenants billed`
      : `${tenantCount} ${tenantCount === 1 ? "tenant" : "tenants"} to bill`;
  }

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-background">
      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
        <header className="mb-8 max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Monthly billing
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            A clear view of what’s been billed and what’s next.
          </p>
        </header>

        <section
          aria-labelledby="billing-status-heading"
          aria-live="polite"
          className="border-y py-6 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:py-8"
        >
          <div className="flex items-start gap-4">
            <div className="mt-1 flex size-10 shrink-0 items-center justify-center border bg-muted/50">
              {loading ? (
                <LoaderCircleIcon
                  aria-label="Loading billing status"
                  className="size-5 animate-spin"
                />
              ) : error ? (
                <AlertCircleIcon
                  aria-hidden="true"
                  className="size-5 text-destructive"
                />
              ) : (
                stateIcon
              )}
            </div>
            <div>
              <p className="text-sm text-muted-foreground">
                {error ? periodLabel : stateLabel || periodLabel}
              </p>
              <h2
                className="mt-1 text-xl font-semibold tracking-tight"
                id="billing-status-heading"
              >
                {error ? "Billing status unavailable" : heading}
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
                {error
                  ? "We couldn’t load your tenant and invoice details. Try again to refresh your billing status."
                  : loading
                    ? "Checking your tenant and invoice records…"
                    : description}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:mt-0 sm:w-48 sm:shrink-0">
            {error ? (
              <Button
                onClick={() => setRefreshKey((key) => key + 1)}
                disabled={loading}
              >
                Try again
              </Button>
            ) : loading ? (
              <Button disabled>
                <LoaderCircleIcon
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
                Loading status
              </Button>
            ) : (
              <Button asChild>
                <Link href={actionHref}>
                  {actionLabel}
                  <ArrowRightIcon aria-hidden="true" className="size-4" />
                </Link>
              </Button>
            )}
            {!error && !loading && tenantCount > 0 && (
              <Button asChild variant="outline">
                <Link href="/tenants">Manage tenants</Link>
              </Button>
            )}
          </div>
        </section>

        {!loading && !error && tenantCount > 0 && (
          <p className="mt-5 text-sm text-muted-foreground">
            Previous meter readings carry forward when you create an invoice.
          </p>
        )}
      </div>
    </main>
  );
}
