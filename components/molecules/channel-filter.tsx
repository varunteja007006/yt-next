import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";

type ChannelOption = { value: string; label: string };

type ChannelFilterProps = {
  options: readonly ChannelOption[];
  value: string;
  onValueChange: (value: string) => void;
};

export function ChannelFilter({
  options,
  value,
  onValueChange,
}: ChannelFilterProps) {
  const selectedOption = options.find((option) => option.value === value);

  return (
    <Combobox
      items={options}
      value={selectedOption ?? null}
      itemToStringLabel={(option) => option.label}
      autoHighlight
      onValueChange={(option) => {
        if (option) onValueChange(option.value);
      }}
    >
      <ComboboxTrigger
        aria-label={`Channel filter, ${selectedOption?.label ?? value}`}
        className="flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-input bg-muted/60 pr-2 pl-2.5 text-left text-xs outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="truncate">
          <ComboboxValue placeholder={value} />
        </span>
      </ComboboxTrigger>
      <ComboboxContent aria-label="Channel filter">
        <ComboboxInput
          aria-label="Search channels"
          placeholder="Search channels…"
        />
        <ComboboxEmpty>No channels found.</ComboboxEmpty>
        <ComboboxList>
          {(option: ChannelOption) => (
            <ComboboxItem key={option.value} value={option}>
              <span className="wrap-anywhere">{option.label}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
