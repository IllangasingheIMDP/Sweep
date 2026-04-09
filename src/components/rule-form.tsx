import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { type Resolver, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";

import { pickDirectory } from "../lib/api";
import { cn } from "../lib/cn";
import type { Action, Condition, ConditionType, Rule, RulePayload } from "../types";

type RuleFormProps = {
  initialRule?: Rule | null;
  isSaving: boolean;
  onCancelEdit: () => void;
  onSubmitRule: (payload: RulePayload, ruleId?: number) => Promise<void>;
};

const conditionOptions: Array<{ value: ConditionType; label: string; placeholder: string }> = [
  { value: "ExtensionEquals", label: "File extension", placeholder: "mp4" },
  { value: "NameContains", label: "File name contains", placeholder: "invoice" },
  { value: "NameStartsWith", label: "File name starts with", placeholder: "Sandman.S01" },
  { value: "RegexMatch", label: "Regex match", placeholder: "(?i).*s\\d{2}e\\d{2}.*" },
  { value: "SizeGreaterThanBytes", label: "File size greater than bytes", placeholder: "1048576" },
  { value: "SizeLessThanBytes", label: "File size less than bytes", placeholder: "1048576" },
  { value: "ModifiedBeforeDays", label: "Modified more than days ago", placeholder: "30" },
];

const ruleSchema = z
  .object({
    name: z.string().min(2, "Give the rule a clear name."),
    isActive: z.boolean(),
    sourceDirectory: z.string().min(1, "Pick a source folder."),
    priority: z.coerce.number(),
    requireDeleteConfirmation: z.boolean(),
    conditions: z
      .array(
        z.object({
          type: z.enum([
            "ExtensionEquals",
            "NameContains",
            "NameStartsWith",
            "RegexMatch",
            "SizeGreaterThanBytes",
            "SizeLessThanBytes",
            "ModifiedBeforeDays",
          ]),
          value: z.string().min(1, "Add a value."),
        }),
      )
      .min(1, "Add at least one condition."),
    actions: z
      .array(
        z.object({
          type: z.enum(["MoveTo", "CopyTo", "RenameTo", "Delete"]),
          value: z.string(),
        }),
      )
      .min(1, "Add at least one action."),
  })
  .superRefine((values, context) => {
    const hasDelete = values.actions.some((action) => action.type === "Delete");
    if (hasDelete && !values.requireDeleteConfirmation) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Delete rules need the delete confirmation safety toggle.",
        path: ["requireDeleteConfirmation"],
      });
    }
  });

type RuleFormData = z.infer<typeof ruleSchema>;

const actionOptions: Array<{
  value: RuleFormData["actions"][number]["type"];
  label: string;
  placeholder: string;
}> = [
  { value: "MoveTo", label: "Move to folder", placeholder: "/home/name/Videos" },
  { value: "CopyTo", label: "Copy to folder", placeholder: "/home/name/Backups" },
  { value: "RenameTo", label: "Rename to", placeholder: "{stem}-{date}" },
  { value: "Delete", label: "Delete permanently", placeholder: "" },
];

export function RuleForm({
  initialRule,
  isSaving,
  onCancelEdit,
  onSubmitRule,
}: RuleFormProps) {
  const [folderBusy, setFolderBusy] = useState(false);
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset,
    setValue,
    watch,
  } = useForm<RuleFormData>({
    resolver: zodResolver(ruleSchema) as Resolver<RuleFormData>,
    defaultValues: toFormValues(initialRule),
  });

  const conditions = useFieldArray({
    control,
    name: "conditions",
  });

  const actions = useFieldArray({
    control,
    name: "actions",
  });

  const actionValues = watch("actions");
  const deleteEnabled = actionValues.some((action) => action.type === "Delete");

  useEffect(() => {
    reset(toFormValues(initialRule));
  }, [initialRule, reset]);

  async function handleFolderPick(field: "sourceDirectory" | `actions.${number}.value`) {
    setFolderBusy(true);
    try {
      const result = await pickDirectory();
      if (result) {
        setValue(field, result, { shouldValidate: true, shouldDirty: true });
      }
    } finally {
      setFolderBusy(false);
    }
  }

  return (
    <section className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-panel backdrop-blur">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-slate-400">
            {initialRule ? "Edit rule" : "Create a rule"}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold text-slate">
            {initialRule ? initialRule.name : "Visual rule builder"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Rules use AND logic for every condition and run actions in order. Lower priority numbers match first when multiple active rules could handle the same file.
          </p>
        </div>
        {initialRule ? (
          <button
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-slate hover:bg-slate/5"
            onClick={onCancelEdit}
            type="button"
          >
            Clear editing state
          </button>
        ) : null}
      </div>

      <form
        className="mt-6 space-y-6"
        onSubmit={handleSubmit(async (values: RuleFormData) => {
          await onSubmitRule(toPayload(values), initialRule?.id);
          if (!initialRule) {
            reset(toFormValues(null));
          }
        })}
      >
        <div className="grid gap-5 lg:grid-cols-[2.1fr_1fr_1fr]">
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate">Rule name</span>
            <input
              className={inputClass(Boolean(errors.name))}
              placeholder="Sort TV episodes"
              {...register("name")}
            />
            {errors.name ? <p className="text-sm text-ember">{errors.name.message}</p> : null}
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate">Priority</span>
            <input className={inputClass(Boolean(errors.priority))} type="number" {...register("priority")} />
          </label>
          <label className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-foam/70 px-4 py-4">
            <input className="h-4 w-4 accent-surf" type="checkbox" {...register("isActive")} />
            <span>
              <span className="block text-sm font-semibold text-slate">Active right away</span>
              <span className="block text-xs text-slate-500">Enable it for watch mode and manual scans.</span>
            </span>
          </label>
        </div>

        <div className="rounded-[1.75rem] border border-slate-200 bg-foam/60 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-slate-400">Watch source</p>
              <p className="mt-1 text-lg font-semibold text-slate">Folder this rule owns</p>
            </div>
            <button
              className="rounded-full bg-surf px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate disabled:cursor-not-allowed disabled:opacity-60"
              disabled={folderBusy}
              onClick={() => void handleFolderPick("sourceDirectory")}
              type="button"
            >
              {folderBusy ? "Opening..." : "Choose folder"}
            </button>
          </div>
          <input
            className={cn(inputClass(Boolean(errors.sourceDirectory)), "mt-4")}
            placeholder="/home/name/Downloads"
            {...register("sourceDirectory")}
          />
          {errors.sourceDirectory ? (
            <p className="mt-2 text-sm text-ember">{errors.sourceDirectory.message}</p>
          ) : null}
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <section className="rounded-[1.75rem] border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-slate-400">IF</p>
                <h3 className="mt-1 text-xl font-semibold text-slate">Conditions</h3>
              </div>
              <button
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-surf hover:text-surf"
                onClick={() => conditions.append({ type: "ExtensionEquals", value: "" })}
                type="button"
              >
                Add condition
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {conditions.fields.map((field, index) => {
                const type = watch(`conditions.${index}.type`);
                const option = conditionOptions.find((item) => item.value === type) ?? conditionOptions[0];
                return (
                  <div key={field.id} className="rounded-2xl border border-slate-200 bg-foam/60 p-4">
                    <div className="grid gap-4 md:grid-cols-[1.1fr_1.3fr_auto]">
                      <select className={inputClass(false)} {...register(`conditions.${index}.type`)}>
                        {conditionOptions.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      <input
                        className={inputClass(Boolean(errors.conditions?.[index]?.value))}
                        placeholder={option.placeholder}
                        {...register(`conditions.${index}.value`)}
                      />
                      <button
                        className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-ember hover:text-ember"
                        onClick={() => conditions.remove(index)}
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                    {errors.conditions?.[index]?.value ? (
                      <p className="mt-2 text-sm text-ember">{errors.conditions[index]?.value?.message}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-[1.75rem] border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-slate-400">THEN</p>
                <h3 className="mt-1 text-xl font-semibold text-slate">Actions</h3>
              </div>
              <button
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-surf hover:text-surf"
                onClick={() => actions.append({ type: "MoveTo", value: "" })}
                type="button"
              >
                Add action
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {actions.fields.map((field, index) => {
                const type = watch(`actions.${index}.type`);
                const option = actionOptions.find((item) => item.value === type) ?? actionOptions[0];
                const needsFolderPicker = type === "MoveTo" || type === "CopyTo";
                const needsValue = type !== "Delete";

                return (
                  <div key={field.id} className="rounded-2xl border border-slate-200 bg-foam/60 p-4">
                    <div className="grid gap-4 md:grid-cols-[1fr_1.4fr_auto_auto]">
                      <select className={inputClass(false)} {...register(`actions.${index}.type`)}>
                        {actionOptions.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      {needsValue ? (
                        <input
                          className={inputClass(Boolean(errors.actions?.[index]?.value))}
                          placeholder={option.placeholder}
                          {...register(`actions.${index}.value`)}
                        />
                      ) : (
                        <div className="rounded-2xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-slate">
                          Permanently removes matched files.
                        </div>
                      )}
                      {needsFolderPicker ? (
                        <button
                          className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-surf hover:text-surf"
                          onClick={() => void handleFolderPick(`actions.${index}.value`)}
                          type="button"
                        >
                          Pick folder
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-ember hover:text-ember"
                        onClick={() => actions.remove(index)}
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                    {errors.actions?.[index]?.value ? (
                      <p className="mt-2 text-sm text-ember">{errors.actions[index]?.value?.message}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <label
          className={cn(
            "flex items-start gap-3 rounded-3xl border px-4 py-4 transition",
            deleteEnabled ? "border-ember/40 bg-ember/10" : "border-slate-200 bg-slate-50",
          )}
        >
          <input className="mt-1 h-4 w-4 accent-ember" type="checkbox" {...register("requireDeleteConfirmation")} />
          <span>
            <span className="block text-sm font-semibold text-slate">Delete safeguard</span>
            <span className="block text-sm text-slate-500">
              Required when a rule includes permanent deletion. It forces an explicit acknowledgement while saving.
            </span>
          </span>
        </label>
        {errors.requireDeleteConfirmation ? (
          <p className="text-sm text-ember">{errors.requireDeleteConfirmation.message}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            className="rounded-full bg-surf px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSaving}
            type="submit"
          >
            {isSaving ? "Saving..." : initialRule ? "Update rule" : "Save rule"}
          </button>
          <p className="text-sm text-slate-500">
            Supported v1 placeholders in rename actions: <code className="rounded bg-slate-100 px-1 py-0.5">{`{stem}`}</code>,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">{`{ext}`}</code>,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">{`{date}`}</code>.
          </p>
        </div>
      </form>
    </section>
  );
}

function toFormValues(rule?: Rule | null): RuleFormData {
  if (!rule) {
    return {
      name: "",
      isActive: true,
      sourceDirectory: "",
      priority: 100,
      requireDeleteConfirmation: false,
      conditions: [{ type: "ExtensionEquals", value: "" }],
      actions: [{ type: "MoveTo", value: "" }],
    };
  }

  return {
    name: rule.name,
    isActive: rule.isActive,
    sourceDirectory: rule.sourceDirectory,
    priority: rule.priority,
    requireDeleteConfirmation: rule.requireDeleteConfirmation,
    conditions: rule.conditions.map((condition) => ({
      type: condition.type,
      value: String("value" in condition ? condition.value : ""),
    })),
    actions: supportedActions(rule.actions),
  };
}

function toPayload(values: RuleFormData): RulePayload {
  return {
    name: values.name.trim(),
    isActive: values.isActive,
    sourceDirectory: values.sourceDirectory.trim(),
    priority: Number(values.priority),
    requireDeleteConfirmation: values.requireDeleteConfirmation,
    conditions: values.conditions.map(parseCondition),
    actions: values.actions.map(parseAction),
  };
}

function parseCondition(condition: RuleFormData["conditions"][number]): Condition {
  switch (condition.type) {
    case "SizeGreaterThanBytes":
    case "SizeLessThanBytes":
    case "ModifiedBeforeDays":
      return {
        type: condition.type,
        value: Number(condition.value),
      } as Condition;
    default:
      return {
        type: condition.type,
        value: condition.value.trim(),
      } as Condition;
  }
}

function parseAction(action: RuleFormData["actions"][number]): Action {
  switch (action.type) {
    case "Delete":
      return { type: "Delete" };
    default:
      return {
        type: action.type,
        value: action.value.trim(),
      } as Action;
  }
}

function inputClass(hasError: boolean) {
  return cn(
    "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate outline-none transition placeholder:text-slate-400",
    hasError
      ? "border-ember ring-2 ring-ember/15"
      : "border-slate-200 focus:border-surf focus:ring-2 focus:ring-surf/15",
  );
}

function supportedActions(actions: Rule["actions"]): RuleFormData["actions"] {
  const supported = actions
    .filter(
      (
        action,
      ): action is
        | { type: "MoveTo"; value: string }
        | { type: "CopyTo"; value: string }
        | { type: "RenameTo"; value: string }
        | { type: "Delete" } =>
        action.type === "MoveTo" ||
        action.type === "CopyTo" ||
        action.type === "RenameTo" ||
        action.type === "Delete",
    )
    .map((action) => ({
      type: action.type,
      value: "value" in action ? String(action.value) : "",
    }));

  return supported.length ? supported : [{ type: "MoveTo", value: "" }];
}
