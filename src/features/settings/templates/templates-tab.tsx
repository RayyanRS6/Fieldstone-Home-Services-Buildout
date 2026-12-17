import { FileStackIcon, PlusIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleIcon } from "@/components/shared/module-badge";
import { PageSection } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import type { ModuleCatalog } from "@/lib/catalog";
import { plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useCatalog, useCurrentCompany, useWorkspaceActions } from "@/store";
import type { EstimateTemplate, ModuleId } from "@/types";
import { TabBody, TabHeader } from "../shared/tab-header";
import { TemplateCard } from "./template-card";
import { TemplateEditorSheet } from "./template-editor-sheet";
import { newTemplateId, priceIndex, summarizeTemplate } from "./template-utils";

interface EditorState {
  session: number;
  open: boolean;
  template?: EstimateTemplate;
  moduleId?: ModuleId;
}

interface IndustryTemplatesProps {
  entry: ModuleCatalog;
  /** Shows the industry heading; a company with one trade does not need it. */
  titled: boolean;
  onOpen: (template: EstimateTemplate) => void;
  onNew: (moduleId: ModuleId) => void;
  onDuplicate: (template: EstimateTemplate) => void;
  onDelete: (template: EstimateTemplate) => void;
}

function IndustryTemplates({ entry, titled, onOpen, onNew, onDuplicate, onDelete }: IndustryTemplatesProps): ReactElement {
  const index = useMemo(() => priceIndex(entry.priceBook), [entry.priceBook]);
  // With one service line, naming it on every card says nothing; a general template is still worth flagging.
  const serviceLabel = (template: EstimateTemplate): string | undefined => {
    if (!template.categoryId) return "Any job of the trade";
    if (entry.granted.length <= 1) return undefined;
    return entry.granted.find((category) => category.id === template.categoryId)?.name;
  };

  const grid =
    entry.templates.length === 0 ? (
      <SectionCard>
        <EmptyState
          action={
            <Button onClick={() => onNew(entry.module.id)} size="sm" variant="outline">
              <PlusIcon aria-hidden="true" />
              New {entry.module.name} template
            </Button>
          }
          compact
          description="Save the lines and scope of a job you quote often, and start the next estimate from it."
          icon={FileStackIcon}
          title={`No ${entry.module.name} templates yet`}
        />
      </SectionCard>
    ) : (
      <ul className="grid min-w-0 gap-4 lg:grid-cols-2">
        {entry.templates.map((template) => (
          <li className="flex min-w-0 *:flex-1" key={template.id}>
            <TemplateCard
              onDelete={() => onDelete(template)}
              onDuplicate={() => onDuplicate(template)}
              onOpen={() => onOpen(template)}
              serviceLabel={serviceLabel(template)}
              summary={summarizeTemplate(template, index)}
              template={template}
            />
          </li>
        ))}
      </ul>
    );

  if (!titled) return grid;
  return (
    <PageSection
      action={
        <Button className="-me-2" onClick={() => onNew(entry.module.id)} size="sm" variant="ghost">
          <PlusIcon aria-hidden="true" />
          New
        </Button>
      }
      description={plural(entry.templates.length, "template")}
      title={
        <span className="flex items-center gap-2">
          <ModuleIcon moduleId={entry.module.id} size="sm" />
          {entry.module.name}
        </span>
      }
    >
      {grid}
    </PageSection>
  );
}

export default function TemplatesTab(): ReactElement {
  const company = useCurrentCompany();
  const catalog = useCatalog();
  const actions = useWorkspaceActions();
  const [editor, setEditor] = useState<EditorState>({ session: 0, open: false });
  const [deleting, setDeleting] = useState<{ open: boolean; template?: EstimateTemplate }>({ open: false });
  const firstModule = catalog.modules[0]?.module.id;

  const openEditor = (template?: EstimateTemplate, moduleId?: ModuleId): void =>
    setEditor((current) => ({ session: current.session + 1, open: true, template, moduleId }));

  const duplicate = (template: EstimateTemplate): void => {
    const copy: EstimateTemplate = { ...template, id: newTemplateId(company.id), name: `${template.name} (copy)`, usageCount: 0 };
    actions.upsertEstimateTemplate(copy);
    notify.success("Template duplicated", copy.name);
  };

  return (
    <TabBody>
      <TabHeader
        actions={
          firstModule && (
            <Button data-testid="template-new" onClick={() => openEditor(undefined, firstModule)}>
              <PlusIcon aria-hidden="true" />
              New template
            </Button>
          )
        }
        description="Start an estimate from a proven quote instead of a blank page. Totals use today’s price book."
        title="Estimate templates"
      />
      {catalog.modules.length === 0 ? (
        <SectionCard>
          <EmptyState
            compact
            description="Templates arrive with the first trade your platform admin activates."
            icon={FileStackIcon}
            title="No templates yet"
          />
        </SectionCard>
      ) : (
        catalog.modules.map((entry) => (
          <IndustryTemplates
            entry={entry}
            key={entry.module.id}
            onDelete={(template) => setDeleting({ open: true, template })}
            onDuplicate={duplicate}
            onNew={(moduleId) => openEditor(undefined, moduleId)}
            onOpen={(template) => openEditor(template)}
            titled={catalog.modules.length > 1}
          />
        ))
      )}

      {firstModule && (
        <TemplateEditorSheet
          catalog={catalog}
          key={`editor-${editor.session}`}
          moduleId={editor.moduleId ?? editor.template?.moduleId ?? firstModule}
          onOpenChange={(open) => setEditor((current) => ({ ...current, open }))}
          onSave={(fields) => {
            const existing = editor.template;
            actions.upsertEstimateTemplate({
              ...fields,
              id: existing?.id ?? newTemplateId(company.id),
              usageCount: existing?.usageCount ?? 0,
            });
            notify.success(existing ? "Template saved" : "Template created", fields.name);
          }}
          open={editor.open}
          template={editor.template}
        />
      )}
      <ConfirmDialog
        confirmLabel="Delete template"
        description={`${deleting.template?.name ?? "This template"} is removed for everyone in the office. Estimates already written from it are not affected.`}
        destructive
        onConfirm={() => {
          const { template } = deleting;
          if (!template) return;
          actions.removeEstimateTemplate(template.id);
          notify.success("Template deleted", template.name);
        }}
        onOpenChange={(open) => setDeleting((current) => ({ ...current, open }))}
        open={deleting.open}
        title="Delete this template?"
      />
    </TabBody>
  );
}
