const fs = require("node:fs");
const path = require("node:path");
const ts = require("../mobile/node_modules/typescript");
const root = path.join(__dirname, "../mobile/src");
for (const filename of fs.readdirSync(root).filter((name) => name.endsWith(".tsx") && !["ui.tsx", "locale.tsx"].includes(name))) {
  const location = path.join(root, filename);
  const source = ts.createSourceFile(location, fs.readFileSync(location, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let hadText = false;
  const transformed = ts.transform(source, [(context) => {
    const factory = context.factory;
    function visit(node) {
      if (ts.isImportDeclaration(node) && node.moduleSpecifier.text === "react-native" &&
          node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
        const imports = node.importClause.namedBindings.elements;
        hadText ||= imports.some((item) => item.name.text === "Text");
        return factory.updateImportDeclaration(node, node.modifiers,
          factory.updateImportClause(node.importClause, node.importClause.isTypeOnly, node.importClause.name,
            factory.updateNamedImports(node.importClause.namedBindings, imports.filter((item) => item.name.text !== "Text"))),
          node.moduleSpecifier, node.attributes);
      }
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "Text") {
        const dynamic = node.children.some((child) => ts.isJsxExpression(child) && child.expression &&
          !ts.isStringLiteral(child.expression) && !["error", "notice", "message"].includes(child.expression.getText(source)));
        if (dynamic && !node.openingElement.attributes.properties.some((p) => p.name?.text === "verbatim")) {
          const opening = factory.updateJsxOpeningElement(node.openingElement, node.openingElement.tagName,
            node.openingElement.typeArguments, factory.updateJsxAttributes(node.openingElement.attributes,
              [...node.openingElement.attributes.properties, factory.createJsxAttribute(factory.createIdentifier("verbatim"))]));
          node = factory.updateJsxElement(node, opening, node.children, node.closingElement);
        }
      }
      return ts.visitEachChild(node, visit, context);
    }
    return (file) => {
      const visited = ts.visitEachChild(file, visit, context);
      if (!hadText) return visited;
      const statements = visited.statements.map((statement) => {
        if (ts.isImportDeclaration(statement) && statement.moduleSpecifier.text === "./ui" &&
            statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings)) {
          const bindings = statement.importClause.namedBindings;
          if (bindings.elements.some((item) => item.name.text === "Text")) return statement;
          return factory.updateImportDeclaration(statement, statement.modifiers,
            factory.updateImportClause(statement.importClause, statement.importClause.isTypeOnly, statement.importClause.name,
              factory.updateNamedImports(bindings, [...bindings.elements,
                factory.createImportSpecifier(false, undefined, factory.createIdentifier("Text"))])),
            statement.moduleSpecifier, statement.attributes);
        }
        return statement;
      });
      return factory.updateSourceFile(visited, statements);
    };
  }]);
  fs.writeFileSync(location, ts.createPrinter().printFile(transformed.transformed[0]));
  transformed.dispose();
}
