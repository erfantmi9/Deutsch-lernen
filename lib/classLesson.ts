/** Is a class lesson chosen? Known before the first paint through an attribute on <html>, like the theme. */

export const CLASS_ATTRIBUTE = "data-in-class";

/** Inline, parser-blocking, in the layout: reads the saved course store (stores/courseStore.ts). */
export const CLASS_INIT_SCRIPT = `try{var c=JSON.parse(localStorage.getItem("deutsch-learner:course"));if(c&&c.state&&c.state.lesson)document.documentElement.setAttribute("${CLASS_ATTRIBUTE}","")}catch(e){}`;
