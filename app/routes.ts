import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("auth/:mode", "routes/auth.tsx"),
  route("local-mailbox", "routes/local-mailbox.tsx"),
  route("commerces", "routes/commerces.tsx"),
  route("commerces/new", "routes/commerce-request.tsx"),
  route("commerces/mine", "routes/my-commerces.tsx"),
  route("commerces/:id", "routes/commerce-editor.tsx"),
  route("admin/applications", "routes/admin-applications.tsx"),
  route("admin/requests", "routes/admin-requests.tsx"),
  route("admin/requests/:id", "routes/admin-request-detail.tsx"),
] satisfies RouteConfig;
