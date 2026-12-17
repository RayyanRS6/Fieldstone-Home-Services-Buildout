/**
 * Store-aware pickers for every form in the product: they read the current
 * company's workspace and catalog (service scope included), search the same
 * way, share one trigger height with `Input` / `Select`, and keep their popups
 * inside a `PhoneFrame` on their own.
 *
 * Searchable (select-style trigger, search in the popup):
 *   CustomerPicker · MemberPicker · TemplatePicker · LeadPicker · JobPicker
 * Multi-select (chips in the field):   MemberMultiPicker
 * Action search (adds, holds no value): PriceBookPicker
 * Tiles:                                ModulePicker
 * Selects:  ServiceCategoryPicker · JobTypePicker · StagePicker · PriorityPicker · LeadSourcePicker
 *
 * @example
 * import { CustomerPicker, MemberPicker, ServiceCategoryPicker } from "@/components/shared/pickers";
 */
export { type TemplatePickerProps, type PriceBookPickerProps, PriceBookPicker, TemplatePicker } from "./pickers/catalog-pickers";
export { type CustomerPickerProps, CustomerPicker } from "./pickers/customer-picker";
export {
  type LeadSourcePickerProps,
  type PriorityPickerProps,
  type StagePickerProps,
  LeadSourcePicker,
  PriorityPicker,
  StagePicker,
} from "./pickers/enum-pickers";
export {
  type MemberMultiPickerProps,
  type MemberPickerProps,
  MemberMultiPicker,
  MemberPicker,
} from "./pickers/member-pickers";
export { type JobPickerProps, type LeadPickerProps, JobPicker, LeadPicker } from "./pickers/record-pickers";
export {
  type JobTypePickerProps,
  type ModulePickerProps,
  type ServiceCategoryPickerProps,
  JobTypePicker,
  ModulePicker,
  ServiceCategoryPicker,
} from "./pickers/service-pickers";
