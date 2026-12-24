import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

/**
 * Hands a generated file to the person: a download on the web; on phones, the
 * system share sheet, where it can be saved to Files/Downloads or opened.
 */
export async function saveFile(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
  dialogTitle: string,
) {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(
      new Blob([bytes as BlobPart], { type: mimeType }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Este aparelho não permite salvar ou compartilhar arquivos.");
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle,
    UTI: mimeType === "application/pdf" ? "com.adobe.pdf" : "public.comma-separated-values-text",
  });
}
