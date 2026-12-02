import { makeSecretProviderDefinitionRegistry } from "@fieldpane/secret-provider-core/shared/definition";
import * as OnePassword from "@fieldpane/secret-provider-onepassword/shared/definition";
import * as ProtonPass from "@fieldpane/secret-provider-protonpass/shared/definition";

export const builtInSecretProviderDefinitions = makeSecretProviderDefinitionRegistry([
  OnePassword.definition,
  ProtonPass.definition,
]);
