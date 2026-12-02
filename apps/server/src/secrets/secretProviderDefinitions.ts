import { builtInSecretProviderDefinitions } from "@fieldpane/secret-provider-definitions/registry";
import * as OnePasswordDriver from "@fieldpane/secret-provider-onepassword/server/driver";
import * as ProtonPassDriver from "@fieldpane/secret-provider-protonpass/server/driver";

/** In the shared registry's order. */
export const BUILT_IN_SECRET_PROVIDER_DRIVER_LIST = [
  OnePasswordDriver.driver,
  ProtonPassDriver.driver,
] as const;

export const secretProviderDefinitions = builtInSecretProviderDefinitions;
