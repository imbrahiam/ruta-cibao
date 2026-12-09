import * as Contacts from "expo-contacts/legacy";

/** One person from the address book, as far as inviting needs: never sent anywhere. */
export type InviteContact = {
  id: string;
  name: string;
  numbers: Array<{ label: string | null; value: string }>;
  photo: string | null;
};

export type ContactsAccess = "granted" | "denied";

/**
 * Phone numbers as people here write them: 809-555-0123 for any North American
 * number (Dominican ones included), anything else as it came.
 */
export function displayPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const local =
    digits.length === 10
      ? digits
      : digits.length === 11 && digits.startsWith("1")
        ? digits.slice(1)
        : null;
  if (!local) return raw.trim();
  return `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`;
}

/** Lower case without accents, so "maría" finds "María". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export async function checkContactsAccess(): Promise<ContactsAccess> {
  return (await Contacts.getPermissionsAsync()).granted ? "granted" : "denied";
}

export async function askForContacts(): Promise<ContactsAccess> {
  const current = await Contacts.getPermissionsAsync();
  if (current.granted) return "granted";
  if (!current.canAskAgain) return "denied";
  const asked = await Contacts.requestPermissionsAsync();
  return asked.granted ? "granted" : "denied";
}

/**
 * The address book, read on this phone: contacts without a number are dropped,
 * the name is given plus family or the organisation, sorted by given name.
 */
export async function readInviteContacts(): Promise<InviteContact[]> {
  const { data } = await Contacts.getContactsAsync({
    fields: [
      Contacts.Fields.FirstName,
      Contacts.Fields.LastName,
      Contacts.Fields.Company,
      Contacts.Fields.PhoneNumbers,
      Contacts.Fields.Image,
    ],
    sort: Contacts.SortTypes.FirstName,
  });
  const people: InviteContact[] = [];
  for (const contact of data) {
    const numbers = new Map<string, InviteContact["numbers"][number]>();
    for (const entry of contact.phoneNumbers ?? []) {
      const value = entry.number?.trim();
      if (value && !numbers.has(value)) {
        numbers.set(value, { label: entry.label ?? null, value });
      }
    }
    if (numbers.size === 0) continue;
    const person = [contact.firstName, contact.lastName]
      .filter(Boolean)
      .join(" ");
    const name = person || contact.company || "";
    if (!name) continue;
    people.push({
      id: contact.id,
      name,
      numbers: [...numbers.values()],
      photo: contact.image?.uri ?? null,
    });
  }
  return people;
}
