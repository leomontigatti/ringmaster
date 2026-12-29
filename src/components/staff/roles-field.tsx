import { Checkbox, CheckboxGroup } from "#/components/ui/checkbox.tsx";
import { FieldSet } from "#/components/ui/field.tsx";
import { roleLabels } from "#/lib/staff.ts";

const roles = Object.entries(roleLabels);

export const RolesField = (props: {
  value: string[];
  onChange: (roles: string[]) => void;
  problem?: string;
}) => (
  <FieldSet legend="Roles" problem={props.problem}>
    <CheckboxGroup value={props.value} onValueChange={(value) => props.onChange([...value])}>
      {roles.map(([role, label]) => (
        <Checkbox key={role} value={role} aria-invalid={props.problem !== undefined || undefined}>
          {label}
        </Checkbox>
      ))}
    </CheckboxGroup>
  </FieldSet>
);
