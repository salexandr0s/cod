import {
  catalogDocument,
  catalogItemTitle,
  catalogTopics,
  firstCatalogQuery,
  type CatalogItem,
} from "@fieldpane/client-runtime/skill-catalog-presentation";
import { skillCatalogProviders } from "@fieldpane/client-runtime/provider-clients";
import { squashAtomCommandFailure } from "@fieldpane/client-runtime/state/runtime";
import type { EnvironmentProject } from "@fieldpane/client-runtime/state/shell";
import { useAtomValue } from "@effect/atom-react";
import { useGT, useLocale, useMessages } from "gt-react-native";
import { useRef, useState } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { AppText as Text, AppTextInput } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { Sheet } from "../../components/ui/Sheet";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { tryOpenExternalUrl } from "../../lib/openExternalUrl";
import { Button } from "../../components/ui/Button";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { Menu } from "../../components/ui/Menu";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { SelectableMarkdownText } from "../../native/SelectableMarkdownText";
import { useMarkdownPreviewStyles } from "../files/FileMarkdownPreview";
import { SettingsSection } from "./components/SettingsSection";

type SkillProject = Pick<EnvironmentProject, "id" | "environmentId" | "workspaceRoot">;

export function ProjectSkillCatalog({ member, label }: { member: SkillProject; label: string }) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsSection title={label}>
        <ListActionRow
          icon="magnifyingglass"
          label={gt("Discover skills")}
          description="skills.sh"
          onPress={() => setOpen(true)}
        />
      </SettingsSection>
      {open && <SkillBrowser member={member} onClose={() => setOpen(false)} />}
    </>
  );
}

function SkillBrowser({ member, onClose }: { member: SkillProject; onClose: () => void }) {
  const gt = useGT();
  const { environmentId } = member;
  const styles = useMarkdownPreviewStyles();
  const messages = useMessages();
  const locale = useLocale();
  const counts = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const [view, setView] = useState<"directory" | "installed">("directory");
  const [section, setSection] = useState<"instructions" | "files">("instructions");
  const lastOffset = useRef<{ x: number; y: number } | undefined>(undefined);
  const [browseOffset, setBrowseOffset] = useState<{ x: number; y: number }>();
  const [text, setText] = useState("");
  const [query, setQuery] = useState<string>(firstCatalogQuery);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [picked, pick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const supported = config?.environment.capabilities.skillCatalog === true;
  const options = config ? skillCatalogProviders(config.providers, config.settings, member.id) : [];
  const provider =
    options.find((p) => p.value === picked) ?? options.find((p) => p.directory) ?? options[0];
  const target = provider?.directory ? { projectId: member.id, instanceId: provider.value } : null;
  const search = useEnvironmentQuery(
    supported && view === "directory" && query
      ? serverEnvironment.skillCatalogSearch({ environmentId, input: { query } })
      : null,
  );
  const preview = useEnvironmentQuery(
    supported && selected
      ? serverEnvironment.skillCatalogPreview({
          environmentId,
          input: { source: selected.source, skillId: selected.skillId },
        })
      : null,
  );
  const installed = useEnvironmentQuery(
    supported && target
      ? serverEnvironment.skillCatalogInstalled({ environmentId, input: target })
      : null,
  );
  const canChange = useAtomValue(
    serverEnvironment.skillCatalogChange.permissionAtom(environmentId),
  );
  const change = useAtomCommand(serverEnvironment.skillCatalogChange, { reportFailure: false });
  const refresh = useAtomCommand(serverEnvironment.refreshProviders, { reportFailure: false });
  const isInstalled = installed.data?.some(
    (item) => selected?.source === item.source && selected.skillId === item.skillId,
  );
  const submit = (value: string) => {
    const q = value.trim();
    if (q.length < 2) return;
    Keyboard.dismiss();
    setView("directory");
    setError(null);
    if (q === query) search.refresh();
    setQuery(q);
  };
  const apply = async () => {
    if (!target || !selected || !canChange || busy || (!isInstalled && !preview.data)) return;
    setBusy(true);
    setError(null);
    const action = isInstalled
      ? { action: "remove" as const }
      : { action: "install" as const, digest: preview.data!.digest };
    const result = await change({
      environmentId,
      input: { ...target, source: selected.source, skillId: selected.skillId, ...action },
    });
    if (result._tag === "Failure") {
      const cause = squashAtomCommandFailure(result);
      setError(cause instanceof Error ? cause.message : gt("The environment request failed."));
    } else {
      installed.refresh();
      void refresh({
        environmentId,
        input: { instanceId: target.instanceId, cwd: member.workspaceRoot, fresh: true },
      });
    }
    setBusy(false);
  };
  const document = selected ? catalogDocument(selected, preview.data?.markdown ?? "") : null;
  const directory = view === "directory";
  const rows: ReadonlyArray<CatalogItem> | null = directory ? search.data : installed.data;
  const topic = catalogTopics.find((item) => item.query === query);
  const blockedReason = !provider?.directory
    ? gt("This provider has no supported project skill directory.")
    : !canChange
      ? gt("Installing or removing skills requires provider management and project write access.")
      : null;
  const retry = (message: string, action: () => void, label = gt("Retry")) => (
    <View className="gap-2 rounded-xl bg-subtle p-3">
      <Text accessibilityRole="alert">{message}</Text>
      <Button size="compact" label={label} onPress={action} />
    </View>
  );
  const providerMenu = (
    <Menu
      accessibilityLabel={gt("Provider")}
      actions={options.map((p) => ({
        id: p.value,
        title: p.label,
        state: p.value === provider?.value ? "on" : "off",
        attributes: { disabled: busy },
      }))}
      onPressAction={({ nativeEvent }) => {
        pick(nativeEvent.event);
        setError(null);
      }}
    >
      <View className="min-h-12 flex-row items-center gap-3">
        <SymbolView name="folder" size={18} tintColorClassName="accent-foreground-muted" />
        <View className="min-w-0 flex-1">
          <Text className="text-xs text-foreground-muted">{gt("Provider")}</Text>
          <Text className="font-fieldpane-semibold">
            {provider?.label ?? gt("Choose provider")}
          </Text>
        </View>
        <SymbolView name="chevron.down" size={14} tintColorClassName="accent-foreground-muted" />
      </View>
    </Menu>
  );
  return (
    <Sheet
      fullHeight
      title={selected ? gt("Skill details") : gt("Discover skills")}
      onClose={onClose}
      dismissDisabled={busy}
    >
      {!supported ? (
        <ScreenScrollView contentInsetAdjustmentBehavior="automatic">
          <Text className="p-4">
            {config ? gt("Update this server to browse public skills.") : gt("Loading…")}
          </Text>
        </ScreenScrollView>
      ) : !selected ? (
        <ScreenScrollView
          key="directory"
          className="flex-1"
          {...(browseOffset && { contentOffset: browseOffset })}
          scrollEventThrottle={64}
          onScroll={(event) => {
            lastOffset.current = event.nativeEvent.contentOffset;
          }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-5 px-4 pt-3 pb-10">
            <SegmentedControl
              selected={view}
              onSelect={setView}
              options={[
                { value: "directory", label: gt("Directory") },
                { value: "installed", label: gt("Installed skills") },
              ]}
            />
            {directory ? (
              <>
                <View className="flex-row items-center gap-2">
                  <View className="min-h-12 min-w-0 flex-1 flex-row items-center gap-2 rounded-xl border border-input-border bg-input px-3">
                    <SymbolView
                      name="magnifyingglass"
                      size={17}
                      tintColorClassName="accent-foreground-muted"
                    />
                    <AppTextInput
                      className="min-h-12 min-w-0 flex-1 text-foreground"
                      accessibilityLabel={gt("Search skills.sh")}
                      placeholder={gt("Search skills.sh")}
                      maxLength={100}
                      autoCorrect={false}
                      autoCapitalize="none"
                      returnKeyType="search"
                      value={text}
                      onChangeText={(value) => {
                        setText(value);
                        if (!value.trim()) setQuery(firstCatalogQuery);
                      }}
                      onSubmitEditing={() => submit(text)}
                    />
                  </View>
                  <Button
                    label={gt("Search")}
                    disabled={text.trim().length < 2}
                    onPress={() => submit(text)}
                  />
                </View>
                <View className="flex-row flex-wrap gap-x-1 gap-y-1">
                  {catalogTopics.map((item) => (
                    <Pressable
                      key={item.query}
                      accessibilityRole="button"
                      accessibilityState={{ selected: item === topic }}
                      onPress={() => {
                        setText("");
                        submit(item.query);
                      }}
                      className={
                        item === topic
                          ? "min-h-11 justify-center rounded-full bg-primary px-3"
                          : "min-h-11 justify-center rounded-full bg-subtle px-3"
                      }
                    >
                      <Text
                        className={
                          item === topic
                            ? "text-sm font-fieldpane-medium text-primary-foreground"
                            : "text-sm font-fieldpane-medium"
                        }
                      >
                        {messages(item.label)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : (
              <View className="rounded-xl border border-separator px-3">{providerMenu}</View>
            )}
            <View className="gap-2">
              <View className="flex-row flex-wrap items-baseline justify-between gap-2">
                <Text accessibilityRole="header" className="text-lg font-fieldpane-semibold">
                  {directory
                    ? topic
                      ? messages(topic.label)
                      : gt("Search results")
                    : gt("Installed skills")}
                </Text>
                {rows && (
                  <Text className="text-xs text-foreground-muted">
                    {gt("{count, plural, one {{count} skill} other {{count} skills}}", {
                      count: rows.length,
                    })}
                  </Text>
                )}
              </View>
              {directory && search.error ? (
                retry(search.error, search.refresh)
              ) : !directory && installed.error ? (
                retry(installed.error, installed.refresh)
              ) : !directory && !target ? (
                <Text>{blockedReason}</Text>
              ) : !rows ? (
                <Text accessibilityLiveRegion="polite">{gt("Loading…")}</Text>
              ) : !rows.length ? (
                <View className="items-center gap-3 rounded-xl border border-separator bg-subtle px-4 py-6">
                  <SymbolView
                    name="square.grid.2x2"
                    size={22}
                    tintColorClassName="accent-foreground-muted"
                  />
                  <Text className="text-center text-foreground-muted">
                    {directory ? gt("No matching entries.") : gt("No skills installed here yet.")}
                  </Text>
                  {!directory && (
                    <Button label={gt("Discover skills")} onPress={() => setView("directory")} />
                  )}
                </View>
              ) : (
                <View className="overflow-hidden rounded-xl border border-separator">
                  {rows.map((item, index) => {
                    const present = installed.data?.some(
                      (key) => key.source === item.source && key.skillId === item.skillId,
                    );
                    return (
                      <Pressable
                        accessibilityRole="button"
                        key={item.source + "/" + item.skillId}
                        onPress={() => {
                          Keyboard.dismiss();
                          setBrowseOffset(lastOffset.current);
                          setSelected(item);
                          setSection("instructions");
                          setError(null);
                        }}
                        className={`min-h-16 flex-row items-center gap-3 px-3 py-3 active:bg-subtle ${index ? "border-t border-separator" : ""}`}
                      >
                        <View
                          accessible={false}
                          importantForAccessibility="no-hide-descendants"
                          accessibilityElementsHidden
                          className="size-9 items-center justify-center rounded-lg bg-secondary"
                        >
                          <Text className="text-sm font-fieldpane-semibold text-secondary-foreground">
                            {item.source.slice(0, 2).toUpperCase()}
                          </Text>
                        </View>
                        <View className="min-w-0 flex-1">
                          <Text numberOfLines={2} className="font-fieldpane-semibold">
                            {catalogItemTitle(item)}
                          </Text>
                          <Text numberOfLines={1} className="text-xs text-foreground-muted">
                            {item.source}
                          </Text>
                        </View>
                        {present ? (
                          <SymbolView
                            name="checkmark.circle"
                            accessibilityLabel={gt("Installed")}
                            size={16}
                            tintColorClassName="accent-primary-text"
                          />
                        ) : (
                          item.installs !== undefined && (
                            <View
                              accessibilityLabel={gt(
                                "{count, plural, one {{count} install} other {{count} installs}}",
                                {
                                  count: item.installs,
                                },
                              )}
                              className="flex-row items-center gap-1"
                            >
                              <SymbolView
                                name="tray.and.arrow.down"
                                size={12}
                                tintColorClassName="accent-foreground-muted"
                              />
                              <Text className="text-xs text-foreground-muted">
                                {counts.format(item.installs)}
                              </Text>
                            </View>
                          )
                        )}
                        <SymbolView
                          name="chevron.right"
                          size={13}
                          tintColorClassName="accent-foreground-muted"
                        />
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        </ScreenScrollView>
      ) : (
        <ScreenScrollView
          key="reader"
          className="flex-1"
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-5 px-4 pt-2 pb-10">
            <Button
              tone="text"
              size="compact"
              icon="chevron.left"
              label={directory ? gt("Search results") : gt("Installed skills")}
              disabled={busy}
              onPress={() => {
                setSelected(null);
                setError(null);
              }}
            />
            <View className="gap-1">
              <Text accessibilityRole="header" className="text-2xl font-fieldpane-semibold">
                {document?.title}
              </Text>
              <Pressable
                accessibilityRole="link"
                className="min-h-11 flex-row items-center gap-1 self-start"
                onPress={() =>
                  void tryOpenExternalUrl(
                    `https://skills.sh/${selected.source}/${selected.skillId}`,
                  )
                }
              >
                <Text className="text-sm text-primary-text">{selected.source}</Text>
                <SymbolView
                  name="arrow.up.right"
                  size={13}
                  tintColorClassName="accent-primary-text"
                />
              </Pressable>
              {preview.data?.description && (
                <Text className="text-foreground-muted">{preview.data.description}</Text>
              )}
            </View>
            <View className="gap-3 rounded-xl border border-separator bg-subtle p-4">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text accessibilityRole="header" className="font-fieldpane-semibold">
                  {gt("Installation")}
                </Text>
                {isInstalled && (
                  <Text
                    accessibilityLiveRegion="polite"
                    className="text-sm font-fieldpane-medium text-primary-text"
                  >
                    {gt("Installed")}
                  </Text>
                )}
              </View>
              {providerMenu}
              {provider?.directory && (
                <Text selectable className="text-xs text-foreground-muted">
                  {[member.workspaceRoot, provider.directory, selected.skillId].join("/")}
                </Text>
              )}
              {blockedReason && (
                <Text className="text-sm text-foreground-muted">{blockedReason}</Text>
              )}
              <Button
                fullWidth
                label={isInstalled ? gt("Remove skill") : gt("Install skill")}
                {...(!isInstalled && { icon: "tray.and.arrow.down" as const })}
                tone={isInstalled ? "secondary" : "primary"}
                disabled={
                  !target || !canChange || !installed.data || (!isInstalled && !preview.data)
                }
                loading={busy}
                onPress={() => void apply()}
              />
              {error &&
                retry(
                  error,
                  () => {
                    setError(null);
                    preview.refresh();
                    installed.refresh();
                  },
                  gt("Refresh"),
                )}
              {installed.error && retry(installed.error, installed.refresh)}
            </View>
            <SegmentedControl
              selected={section}
              onSelect={setSection}
              options={[
                { value: "instructions", label: gt("Instructions") },
                { value: "files", label: gt("Included files") },
              ]}
            />
            {preview.error ? (
              retry(preview.error, preview.refresh)
            ) : !preview.data ? (
              <Text>{gt("Loading…")}</Text>
            ) : section === "files" ? (
              <View className="rounded-xl border border-separator px-3">
                {preview.data.files.map((file, index) => (
                  <View
                    key={file}
                    className={`min-h-11 flex-row items-center gap-2 py-2 ${index ? "border-t border-separator" : ""}`}
                  >
                    <SymbolView
                      name="doc.text"
                      size={16}
                      tintColorClassName="accent-foreground-muted"
                    />
                    <Text selectable className="min-w-0 flex-1 text-sm">
                      {file}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <SelectableMarkdownText
                markdown={document?.markdown ?? ""}
                textStyle={styles.nativeTextStyle}
                renderImage={(image) => <Text>{image.alt ?? image.href}</Text>}
              />
            )}
          </View>
        </ScreenScrollView>
      )}
    </Sheet>
  );
}
