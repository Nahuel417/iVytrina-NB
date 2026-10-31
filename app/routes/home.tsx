import { Link } from "react-router";
import { ArrowRightIcon, CheckIcon, LogInIcon, StoreIcon, UserPlusIcon } from "lucide-react";
import { AppShell } from "~/components/app-shell";
import { MotionIcon } from "~/components/motion-icon";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import type { Route } from "./+types/home";

export function meta(_: Route.MetaArgs) {
  return [{ title: "Apple Marketplace — Local development" }];
}

const available = [
  "Local accounts with email verification",
  "Commerce applications with branches",
  "Administrator review and audit trail",
];

export default function Home() {
  return (
    <AppShell width="wide">
      <div className="grid gap-10 lg:min-h-[60vh] lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
        <section className="flex flex-col items-start gap-5">
          <Badge variant="outline" className="border-primary/25 bg-accent text-accent-foreground">
            Local preview
          </Badge>
          <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Apple Marketplace
          </h1>
          <p className="max-w-prose text-lg leading-relaxed text-muted-foreground">
            A focused way to find Apple products across local stores, check availability by
            branch and contact the seller directly.
          </p>
          <p className="text-sm text-muted-foreground">Local development environment is ready.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="lg" className="group">
              <Link to="/auth/login">
                <MotionIcon icon={LogInIcon} motion="navigate" data-icon="inline-start" />
                Sign in
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="group">
              <Link to="/auth/register">
                <MotionIcon icon={UserPlusIcon} motion="create" data-icon="inline-start" />
                Create account
              </Link>
            </Button>
          </div>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <StoreIcon aria-hidden="true" className="size-4 text-primary" />
              <h2 className="text-base font-semibold tracking-tight">What works today</h2>
            </CardTitle>
            <CardDescription>
              Private tools for store owners and administrators. Public listings are next.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ul className="flex flex-col gap-2.5">
              {available.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <CheckIcon aria-hidden="true" className="size-3" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Coming next</p>
              <p className="mt-1">
                Apple catalog, product listings and a public search experience.
              </p>
            </div>
            <Link
              to="/commerces"
              className="group inline-flex w-fit items-center gap-1.5 rounded-md text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              Go to my commerces
              <MotionIcon icon={ArrowRightIcon} motion="navigate" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
