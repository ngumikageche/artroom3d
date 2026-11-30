import assert from "node:assert/strict";
import { test } from "node:test";
import { aliasFor, nextPage, parseLocation } from "./routes.mjs";

test("after signing in, ?next= leads only to a page of this site", () => {
  assert.equal(nextPage("/account?next=%2Fcheckout"), "/checkout");
  assert.equal(nextPage("/account?next=%2Fproducts%3Fq%3Dzinc"), "/products?q=zinc");
  for (const elsewhere of ["//evil.example", "/\\evil.example", "https://evil.example", "evil", "/api/public/customers/me", "/webhooks/regex", ""]) {
    assert.equal(nextPage(`/account?next=${encodeURIComponent(elsewhere)}`), "", elsewhere);
  }
  assert.equal(nextPage("/account"), "");
});

test("the account's pages have addresses of their own, and the usual words lead to them", () => {
  assert.equal(parseLocation("/account/create").route, "create-account");
  assert.equal(parseLocation("/account/verify-email", "?token=x").route, "verify-email");
  assert.equal(parseLocation("/account/forgot-password").route, "forgot-password");
  assert.equal(parseLocation("/account/reset-password", "?token=x").route, "reset-password");
  assert.equal(aliasFor("/login"), "/account");
  assert.equal(aliasFor("/sign-up"), "/account/create");
});
