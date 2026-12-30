import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import type { PhrasingContent, RootContent, Table } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

const styles = StyleSheet.create({
  page: { paddingTop: 54, paddingBottom: 60, paddingHorizontal: 60, fontFamily: "Times-Roman", fontSize: 10.5, lineHeight: 1.4 },
  h1: { fontFamily: "Times-Bold", fontSize: 18, textAlign: "center", marginBottom: 14 },
  h2: { fontFamily: "Times-Bold", fontSize: 12.5, textTransform: "uppercase", marginTop: 8, marginBottom: 6 },
  h3: { fontFamily: "Times-Bold", fontSize: 11.5, marginTop: 8, marginBottom: 2 },
  p: { marginBottom: 7 },
  // Items are indented blocks with their number (1., 1.1., …) inline at the start of the first paragraph.
  listItem: { marginLeft: 14 },
  coverPage: { paddingTop: 44, paddingBottom: 50, fontSize: 10, lineHeight: 1.3 },
  table: { borderWidth: 1, borderColor: "#71717a", marginVertical: 10 },
  row: { flexDirection: "row" },
  cell: { flex: 1, borderWidth: 0.5, borderColor: "#71717a", padding: 4 },
  firstCell: { flex: 0.8 },
  rule: { borderBottomWidth: 0.5, borderBottomColor: "#a1a1aa", marginVertical: 8 },
  // Anchored from the top: with `bottom`, react-pdf miscomputes the footer box on long documents.
  // Above the top margin (paddingTop 54), on every page.
  notice: { position: "absolute", top: 22, left: 60, right: 60, textAlign: "center", fontSize: 7.5, color: "#71717a", fontFamily: "Helvetica-Oblique" },
  pageNumber: { position: "absolute", top: 792 - 28 - 12, left: 0, right: 0, textAlign: "center", fontSize: 9, color: "#52525b" },
});

type Marks = { bold?: boolean; italic?: boolean };

function font({ bold, italic }: Marks): string {
  if (bold && italic) return "Times-BoldItalic";
  if (bold) return "Times-Bold";
  if (italic) return "Times-Italic";
  return "Times-Roman";
}

function inline(nodes: PhrasingContent[], marks: Marks = {}): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.type) {
      case "text":
        // Non-breaking spaces (used for empty table cells) are not needed in the PDF.
        return node.value.replace(/ /g, " ");
      case "strong":
        return <Text key={i} style={{ fontFamily: font({ ...marks, bold: true }) }}>{inline(node.children, { ...marks, bold: true })}</Text>;
      case "emphasis":
        return <Text key={i} style={{ fontFamily: font({ ...marks, italic: true }) }}>{inline(node.children, { ...marks, italic: true })}</Text>;
      case "link":
        return <Link key={i} src={node.url} style={{ color: "#1d4ed8", textDecoration: "underline" }}>{inline(node.children, marks)}</Link>;
      case "break":
        return "\n";
      case "inlineCode":
        return node.value;
      default:
        return null; // raw HTML etc. is not supported in the templates
    }
  });
}

function tableBlock(node: Table, key: number): ReactNode {
  return (
    <View key={key} style={styles.table} wrap={false}>
      {node.children.map((row, r) => (
        <View key={r} style={styles.row} wrap={false}>
          {row.children.map((cell, c) => (
            <View
              key={c}
              style={[styles.cell, c === 0 ? styles.firstCell : {}, r === 1 && c > 0 ? { minHeight: 34 } : {}]}
            >
              <Text style={r === 0 ? { fontFamily: "Times-Bold", textAlign: "center" } : {}}>{inline(cell.children)}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Renders blocks; ``prefix`` numbers nested ordered lists as 1., 1.1., 1.1.1. like the preview. */
function blocks(nodes: RootContent[], prefix = ""): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.type) {
      case "heading": {
        const style = node.depth === 1 ? styles.h1 : node.depth === 2 ? styles.h2 : styles.h3;
        return <Text key={i} style={style} minPresenceAhead={40}>{inline(node.children)}</Text>;
      }
      case "paragraph":
        return <Text key={i} style={styles.p}>{inline(node.children)}</Text>;
      case "list":
        return (
          <View key={i}>
            {node.children.map((item, j) => {
              const number = node.ordered ? `${prefix}${(node.start ?? 1) + j}` : "";
              const [first, ...rest] = item.children;
              const marker = number ? `${number}. ` : "";
              return (
                <View key={j} style={styles.listItem}>
                  {first?.type === "paragraph" ? (
                    <Text style={styles.p}>{marker}{inline(first.children)}</Text>
                  ) : (
                    <>
                      {marker && <Text>{marker}</Text>}
                      {first && blocks([first], number ? `${number}.` : prefix)}
                    </>
                  )}
                  {blocks(rest, number ? `${number}.` : prefix)}
                </View>
              );
            })}
          </View>
        );
      case "table":
        return tableBlock(node, i);
      case "thematicBreak":
        return <View key={i} style={styles.rule} />;
      default:
        return null;
    }
  });
}

function parse(markdown: string): RootContent[] {
  return unified().use(remarkParse).use(remarkGfm).parse(markdown).children;
}

/**
 * A document as a PDF: Cover Page first, Standard Terms starting on a new page.
 * `notice` (the draft disclaimer) is printed in the top margin of every page, outside the contract text.
 */
export function DocumentPdf({ title, cover, terms, notice }: { title: string; cover: string; terms: string; notice?: string }) {
  const footer = (
    <>
      {notice && (
        <Text style={styles.notice} fixed>
          {notice}
        </Text>
      )}
      <Text
        style={styles.pageNumber}
        fixed
        render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
      />
    </>
  );
  return (
    <Document title={title}>
      <Page size="LETTER" style={[styles.page, styles.coverPage]}>
        {blocks(parse(cover))}
        {footer}
      </Page>
      <Page size="LETTER" style={styles.page}>
        {blocks(parse(terms))}
        {footer}
      </Page>
    </Document>
  );
}
