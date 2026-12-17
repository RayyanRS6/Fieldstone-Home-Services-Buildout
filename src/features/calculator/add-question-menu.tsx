import { PlusIcon } from "lucide-react";
import type { ReactElement } from "react";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import type { QuestionType } from "./lib/ops";
import { QUESTION_TYPE_ORDER, QUESTION_TYPES } from "./parts";

export interface AddQuestionMenuProps {
  onAdd: (type: QuestionType) => void;
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}

/** "Add question" with the three question types to pick from. */
export function AddQuestionMenu({
  onAdd,
  label = "Add question",
  variant = "outline",
  size = "sm",
  className,
}: AddQuestionMenuProps): ReactElement {
  return (
    <Menu>
      <MenuTrigger render={<Button className={className} size={size} variant={variant} />}>
        <PlusIcon aria-hidden="true" />
        {label}
      </MenuTrigger>
      <MenuPopup align="start" className={`w-64 ${MENU_POPUP}`}>
        <MenuGroup>
          <MenuGroupLabel>Question type</MenuGroupLabel>
          {QUESTION_TYPE_ORDER.map((type) => {
            const { icon: Icon, label: typeLabel, hint } = QUESTION_TYPES[type];
            return (
              <MenuItem className="items-start py-1.5" key={type} onClick={() => onAdd(type)}>
                <Icon aria-hidden="true" className="mt-0.5" />
                <span className="flex min-w-0 flex-col">
                  <span>{typeLabel}</span>
                  <span className="text-muted-foreground text-xs">{hint}</span>
                </span>
              </MenuItem>
            );
          })}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
