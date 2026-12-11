/**
 * The user menu under the person's initials (R50): who they are, the theme (R45), the company's
 * settings (R76), and signing out. Radix's dropdown menu gives it its keyboard: Enter, Space or
 * the down arrow opens it, the arrows move, Enter or Space chooses, and Escape closes it with
 * focus back on the button.
 */
import { DropdownMenu } from "radix-ui";
import { useNavigate } from "react-router";
import { useSaveTheme, useSettings } from "../api/hooks";
import type { Theme } from "../api/types";
import { initials, shownName } from "../auth/initials";
import { useSession } from "../auth/SessionProvider";
import { ACCOUNTING_LINKS } from "../finance/books/links";
import { storedTheme } from "../lib/theme";
import { Icon } from "./Icon";
import "./UserMenu.css";

const CHOICES: { theme: Theme; label: string; icon: string }[] = [
  { theme: "light", label: "Light", icon: "sun" },
  { theme: "dark", label: "Dark", icon: "moon" },
  { theme: "system", label: "System", icon: "screen" },
];

export function UserMenu() {
  const { person, signOut } = useSession();
  // Until the saved theme loads, the menu shows the browser's copy and its choices wait, so a
  // failed save always has a saved theme to go back to. If it couldn't load, opening the menu
  // tries again.
  const settings = useSettings();
  const saved = settings.data?.theme;
  const save = useSaveTheme();
  const navigate = useNavigate();
  const retryIfFailed = (open: boolean) => {
    if (open && settings.isError) void settings.refetch();
  };
  if (!person) return null;
  const name = shownName(person);
  const label = `Account: ${name}`;

  return (
    <DropdownMenu.Root onOpenChange={retryIfFailed}>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="initials" aria-label={label} title={label}>
          {initials(person)}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="usermenu" align="end" sideOffset={8}>
          <div className="usermenu-who">
            <span className="usermenu-name">{name}</span>
            {person.displayName ? <span className="usermenu-email">{person.email}</span> : null}
          </div>
          <DropdownMenu.Label className="usermenu-label">Theme</DropdownMenu.Label>
          {settings.isError ? <p className="usermenu-note">Couldn't load your theme. Try again in a moment.</p> : null}
          <DropdownMenu.RadioGroup
            value={saved ?? storedTheme()}
            onValueChange={(value) => save.mutate(value as Theme)}
          >
            {CHOICES.map((choice) => (
              <DropdownMenu.RadioItem
                key={choice.theme}
                value={choice.theme}
                className="usermenu-item"
                disabled={saved === undefined}
              >
                <Icon name={choice.icon} />
                {choice.label}
                <DropdownMenu.ItemIndicator className="usermenu-check">
                  <Icon name="check" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Group>
            <DropdownMenu.Label className="usermenu-label usermenu-group">{ACCOUNTING_LINKS.label}</DropdownMenu.Label>
            {ACCOUNTING_LINKS.links.map((link) => (
              <DropdownMenu.Item key={link.to} className="usermenu-item" onSelect={() => navigate(link.to)}>
                {link.label}
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Group>
          <DropdownMenu.Item className="usermenu-item usermenu-company" onSelect={() => navigate("/settings")}>
            <Icon name="building" />
            Company settings
          </DropdownMenu.Item>
          <DropdownMenu.Item className="usermenu-item usermenu-signout" onSelect={() => void signOut()}>
            <Icon name="signout" />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
