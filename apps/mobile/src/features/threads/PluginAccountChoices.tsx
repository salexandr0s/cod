import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ThreadId } from "@fieldpane/contracts";
import { useNavigation } from "@react-navigation/native";
import { useGT } from "gt-react-native";
import { View } from "react-native";
import { AppText } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { openSettings } from "../settings/settings-navigation";

export function PluginAccountChoices({
  environmentId,
  threadId,
}: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const supported = useAtomValue(
    serverEnvironment.configValueAtom(environmentId),
    (config) => config?.environment.capabilities.hostedPlugins === true,
  );
  const permitted = useAtomValue(serverEnvironment.pluginsChoose.permissionAtom(environmentId));
  const requests = useEnvironmentQuery(
    supported && permitted
      ? serverEnvironment.pluginsWatchChoices({ environmentId, input: { threadId } })
      : null,
  );
  const choose = useAtomCommand(serverEnvironment.pluginsChoose);
  return requests.data?.map((q) => {
    const pick = (connectionId: string | null) =>
      void choose({
        environmentId,
        input: { threadId, serviceId: q.serviceId, requestId: q.requestId, connectionId },
      });
    return (
      <View key={q.requestId} className="gap-2 rounded-xl bg-subtle p-3">
        <AppText className="font-fieldpane-semibold">
          {gt("Choose an account for {service}", { service: q.serviceName })}
        </AppText>
        {q.previousLabel && (
          <AppText>{gt("{account} is unavailable.", { account: q.previousLabel })}</AppText>
        )}
        <View className="flex-row flex-wrap gap-2">
          {q.choices.map((item) => (
            <Button size="compact" label={item.label} key={item.id} onPress={() => pick(item.id)} />
          ))}
          <Button
            size="compact"
            label={gt("Manage plugins")}
            onPress={() => openSettings(navigation, "SettingsPlugins", { machine: environmentId })}
          />
          <Button size="compact" label={gt("Cancel")} tone="text" onPress={() => pick(null)} />
        </View>
      </View>
    );
  });
}
