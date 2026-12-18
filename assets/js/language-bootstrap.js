/* Apply the saved language direction before page styles and layout render. */
(()=> {
 let language="ar";
 try { language=localStorage.getItem("luvora-language")==="en"?"en":"ar"; } catch(e) {}
 const root=document.documentElement;
 root.lang=language;
 root.dir=language==="en"?"ltr":"rtl";
 root.classList.toggle("lang-en",language==="en");
})();
