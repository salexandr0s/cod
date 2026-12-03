import type {
  EnvironmentId,
  PluginChange,
  PluginConnection,
  PluginListing,
  PluginProvider,
} from "@fieldpane/contracts";
import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react-native";
import { useState } from "react";
import type { StaticScreenProps } from "@react-navigation/native";
import { Linking, View } from "react-native";
import { AppText, AppTextInput } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { Button } from "../../components/ui/Button";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { ThemedSwitch } from "../../components/ui/ThemedSwitch";
import { uuidv4 } from "../../lib/uuid";
import { formatEnvironmentQueryError, useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsScreen } from "./components/SettingsScreen";
import { pluginBrand } from "@fieldpane/shared/pluginBrand";
import { Svg, Path } from "react-native-svg";
import { useAppearancePreferences } from "./appearance/AppearancePreferencesProvider";
import { useSettingsEnvironmentFilter } from "./settings-environment-filter";

type Editor = {
  id: string;
  name: string;
  endpoint: string;
  label: string;
  providers: readonly PluginProvider[];
  existing: boolean;
};
const rowClass = "flex-row items-center gap-3 border-t border-border-subtle py-3";

export function SettingsPluginsRouteScreen({
  route,
}: StaticScreenProps<{ machine?: EnvironmentId } | undefined>) {
  const gt = useGT();
  const { availableTargets } = useSettingsEnvironmentFilter();
  const [picked, setPicked] = useState<EnvironmentId | null>(route.params?.machine ?? null);
  const target =
    picked === null
      ? availableTargets[0]
      : availableTargets.find((t) => t.environmentId === picked);
  return (
    <SettingsScreen
      title={gt("Plugins")}
      menus={[
        {
          title: gt("Select machine"),
          icon: "server.rack",
          items: availableTargets.map((t) => ({
            id: t.environmentId,
            title: t.label,
            selected: t.environmentId === target?.environmentId,
            onPress: () => setPicked(t.environmentId),
          })),
        },
      ]}
    >
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-4 px-5 pt-4 pb-8"
      >
        {target ? (
          <View className="gap-3">
            <AppText textRole="footnote">{target.label}</AppText>
            <MachinePlugins key={target.environmentId} environmentId={target.environmentId} />
          </View>
        ) : (
          <AppText>{gt("Connect a machine to manage its plugins.")}</AppText>
        )}
      </ScreenScrollView>
    </SettingsScreen>
  );
}

function PluginLogo({ endpoint }: { endpoint: string }) {
  const { themeAppearance } = useAppearancePreferences();
  const logo = pluginBrand(endpoint);
  return logo ? (
    <Svg width={24} height={24} viewBox="0 0 24 24" accessible={false}>
      <Path
        d={logo.path}
        fill={logo.color ?? (themeAppearance === "dark" ? "#fafafa" : "#171717")}
      />
    </Svg>
  ) : (
    <SymbolView name="link" size={24} tintColorClassName="accent-foreground-muted" />
  );
}

function MachinePlugins({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const supported = useAtomValue(
    serverEnvironment.configValueAtom(environmentId),
    (config) => config?.environment.capabilities.hostedPlugins === true,
  );
  const allowed = useAtomValue(serverEnvironment.pluginsChange.permissionAtom(environmentId));
  const [directory, showDirectory] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [cursors, setCursors] = useState<readonly string[]>([]);
  const [editor, edit] = useState<Editor | null>(null);
  const [signIn, setSignIn] = useState<{ id: string; url: string } | null>(null);
  const [callback, setCallback] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cursor = cursors.at(-1);
  const connections = useEnvironmentQuery(
    supported && allowed ? serverEnvironment.pluginsWatch({ environmentId, input: {} }) : null,
  );
  const listings = useEnvironmentQuery(
    supported && allowed && directory && !editor
      ? serverEnvironment.pluginsSearch({
          environmentId,
          input: { query: search, ...(cursor ? { cursor } : {}) },
        })
      : null,
  );
  const change = useAtomCommand(serverEnvironment.pluginsChange, { reportFailure: false });
  async function save(input: PluginChange) {
    setBusy(true);
    setError(null);
    const result = await change({ environmentId, input });
    setBusy(false);
    if (result._tag === "Failure") {
      setError(formatEnvironmentQueryError(result.cause));
      return;
    }
    setConfirm(false);
    edit(null);
    showDirectory(false);
    setCallback("");
    setSignIn(
      result.value.authorizationUrl ? { id: input.id, url: result.value.authorizationUrl } : null,
    );
  }
  function openEditor(item?: PluginConnection, listing?: PluginListing) {
    const name = item?.serviceName ?? listing?.name ?? "";
    edit({
      id: item?.id ?? uuidv4(),
      name,
      endpoint: item?.endpoint ?? listing?.endpoint ?? "",
      label: item?.label ?? name,
      providers: item?.providers ?? ["codex", "claudeAgent"],
      existing: !!item,
    });
    setError(null);
    setConfirm(false);
  }
  function submitSearch() {
    setCursors([]);
    setSearch(query.trim());
  }
  const auth =
    signIn && connections.data?.find((it) => it.id === signIn.id)?.status !== "connected"
      ? signIn
      : null;
  const message = error ?? connections.error ?? (directory && !editor ? listings.error : null);
  if (!supported || !allowed)
    return (
      <AppText>
        {supported
          ? gt("You need permission to manage providers on this machine.")
          : gt("Update this machine to use hosted plugins.")}
      </AppText>
    );
  return (
    <View className="gap-3">
      {message && <AppText accessibilityRole="alert">{message}</AppText>}
      {auth ? (
        <>
          <Button
            label={gt("Open sign-in page")}
            onPress={() =>
              void Linking.openURL(auth.url).catch(() =>
                setError(gt("Could not open the sign-in page.")),
              )
            }
          />
          <AppText>
            {gt("If you signed in from another device, paste the final browser URL here.")}
          </AppText>
          <AppTextInput
            accessibilityLabel={gt("Callback URL")}
            autoCapitalize="none"
            autoCorrect={false}
            value={callback}
            onChangeText={setCallback}
          />
          <Button
            label={gt("Finish sign-in")}
            disabled={busy || !callback.trim()}
            onPress={() =>
              void save({ action: "finish", id: auth.id, callbackUrl: callback.trim() })
            }
          />
          <Button label={gt("Close")} tone="text" onPress={() => setSignIn(null)} />
        </>
      ) : editor ? (
        <>
          <AppText>{gt("Server URL")}</AppText>
          <AppTextInput
            accessibilityLabel={gt("Server URL")}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!editor.existing}
            value={editor.endpoint}
            onChangeText={(endpoint) => edit({ ...editor, endpoint })}
          />
          <AppText>{gt("Connection name")}</AppText>
          <AppTextInput
            accessibilityLabel={gt("Connection name")}
            value={editor.label}
            maxLength={120}
            onChangeText={(label) => edit({ ...editor, label })}
          />
          {(["claudeAgent", "codex"] as const).map((provider) => (
            <View key={provider} className="flex-row items-center justify-between">
              <AppText>{provider === "codex" ? "Codex" : "Claude Code"}</AppText>
              <ThemedSwitch
                accessibilityLabel={provider === "codex" ? "Codex" : "Claude Code"}
                value={editor.providers.includes(provider)}
                onValueChange={(on) =>
                  edit({
                    ...editor,
                    providers: on
                      ? [...editor.providers, provider]
                      : editor.providers.filter((it) => it !== provider),
                  })
                }
              />
            </View>
          ))}
          <Button
            label={editor.existing ? gt("Save changes") : gt("Connect")}
            disabled={busy || !editor.label.trim() || !editor.endpoint.trim()}
            tone="primary"
            onPress={() => {
              if (editor.existing) {
                void save({
                  action: "edit",
                  id: editor.id,
                  label: editor.label,
                  providers: editor.providers,
                });
                return;
              }
              let endpoint: URL;
              try {
                endpoint = new URL(editor.endpoint);
              } catch {
                setError(gt("Enter a valid server URL."));
                return;
              }
              void save({
                action: "add",
                id: editor.id,
                label: editor.label,
                name: editor.name || endpoint.hostname,
                endpoint: endpoint.href,
                providers: editor.providers,
              });
            }}
          />
          {editor.existing && (
            <Button
              label={gt("Reconnect")}
              disabled={busy}
              onPress={() => void save({ action: "sign-in", id: editor.id })}
            />
          )}
          {editor.existing && (
            <Button
              label={confirm ? gt("Confirm disconnect") : gt("Disconnect")}
              disabled={busy}
              tone="danger"
              onPress={() =>
                confirm ? void save({ action: "disconnect", id: editor.id }) : setConfirm(true)
              }
            />
          )}
          <Button
            label={gt("Cancel")}
            disabled={busy}
            tone="text"
            onPress={() => {
              edit(null);
              setError(null);
            }}
          />
        </>
      ) : (
        <>
          <View className="flex-row flex-wrap gap-2">
            <Button
              label={directory ? gt("Connections") : gt("Browse directory")}
              onPress={() => {
                showDirectory(!directory);
                setError(null);
              }}
            />
            <Button label={gt("Add by URL")} onPress={() => openEditor()} />
          </View>
          {directory ? (
            <>
              <View className="flex-row items-center gap-2">
                <AppTextInput
                  className="min-w-0 flex-1"
                  value={query}
                  onChangeText={setQuery}
                  accessibilityLabel={gt("Search plugins")}
                  placeholder={gt("Search plugins")}
                  returnKeyType="search"
                  onSubmitEditing={submitSearch}
                />
                <Button label={gt("Search")} onPress={submitSearch} />
              </View>
              {listings.data?.entries.map((item) => (
                <View key={item.endpoint} className={rowClass}>
                  <PluginLogo endpoint={item.endpoint} />
                  <View className="min-w-0 flex-1 gap-1">
                    <AppText textRole="body" className="font-fieldpane-semibold">
                      {item.name}
                    </AppText>
                    <AppText textRole="footnote" className="text-foreground-muted">
                      {item.description}
                    </AppText>
                    <AppText textRole="caption" className="text-foreground-muted" numberOfLines={1}>
                      {item.publisher} · {item.endpoint}
                    </AppText>
                  </View>
                  <View className="shrink-0">
                    <Button
                      label={gt("Add")}
                      accessibilityLabel={`${gt("Add")} · ${item.name}`}
                      size="compact"
                      onPress={() => openEditor(undefined, item)}
                    />
                  </View>
                </View>
              ))}
              {listings.isSuccess && !listings.data?.entries.length && (
                <AppText>{gt("No hosted plugins on this page.")}</AppText>
              )}
              {cursor && (
                <Button label={gt("Previous")} onPress={() => setCursors(cursors.slice(0, -1))} />
              )}
              {listings.data?.cursor && (
                <Button
                  label={gt("Next")}
                  onPress={() => {
                    if (listings.data?.cursor) setCursors([...cursors, listings.data.cursor]);
                  }}
                />
              )}
            </>
          ) : (
            <>
              {connections.isSuccess && !connections.data?.length && (
                <AppText>{gt("Browse the directory to connect your first service.")}</AppText>
              )}
              {connections.data?.map((item) => (
                <View key={item.id} className={rowClass}>
                  <PluginLogo endpoint={item.endpoint} />
                  <View className="min-w-0 flex-1 gap-1">
                    <AppText textRole="body" className="font-fieldpane-semibold">
                      {item.label}
                    </AppText>
                    <AppText textRole="footnote" className="text-foreground-muted">
                      {item.account ?? item.serviceName} ·{" "}
                      {item.status === "connected" ? gt("Connected") : gt("Sign-in required")}
                    </AppText>
                    <AppText textRole="caption" className="text-foreground-muted" numberOfLines={1}>
                      {item.endpoint}
                    </AppText>
                    <AppText textRole="caption" className="text-foreground-muted">
                      {item.providers
                        .map((p) => (p === "codex" ? "Codex" : "Claude Code"))
                        .join(" · ")}
                    </AppText>
                  </View>
                  <View className="shrink-0">
                    <Button
                      size="compact"
                      label={gt("Manage")}
                      accessibilityLabel={`${gt("Manage")} · ${item.label}`}
                      onPress={() => openEditor(item)}
                    />
                  </View>
                </View>
              ))}
            </>
          )}
        </>
      )}
    </View>
  );
}
