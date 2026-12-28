// Changes to Carbon's own look, loaded only if the file exists: delete carbon-overrides.scss for default Carbon.
// A module of its own, imported after styles.scss, so the overrides come after Carbon (an eager glob in main.tsx is
// hoisted above main's imports and would load them first).
import.meta.glob('./carbon-overrides.scss', { eager: true });
