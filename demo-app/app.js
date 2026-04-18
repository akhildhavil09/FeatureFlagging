const workerURL = "http://localhost:8787";

function generateUserID() {
  let id = localStorage.getItem("demo_user");

  if (!id) {
    id = Math.random().toString(36).substring(2);
    localStorage.setItem("demo_user", id);
  }

  return id;
}

async function getVariant(featureFlag) {
  const userId = generateUserID();

  try {
    const res = await fetch(`${workerURL}/check/${featureFlag}?user_id=${userId}`);
    const data = await res.json();
    
    console.log(`Worker response for ${featureFlag}:`, data);
    
    // Return "variant" if flag is enabled, "control" if disabled
    return data.enabled ? "variant" : "control";
  } catch (error) {
    console.error(`Failed to fetch variant for ${featureFlag}, using control:`, error);
    return "control";
  }
}

function renderControl() {
  return `
    <form>
      <input placeholder="Email" type="email" required />
      <input placeholder="Password" type="password" required />
      <button class="signup-btn">Sign Up</button>
      <div class="variant-label">Variant: 1 Control</div>
    </form>
  `;
}

function renderVariant() {
  return `
    <form>
      <input placeholder="Email" type="email" required />
      <input placeholder="Password" type="password" required />
      <input placeholder="Confirm Password" type="password" required />
      <button class="signup-btn">Sign Up</button>
      <div class="variant-label">Variant: experiment</div>
    </form>
  `;
}

function applyTheme(theme){
  if (theme === "dark") {
    document.body.classList.add("dark");
  }else{
    document.body.classList.remove("dark");
  } 
}

function setupThemeToggle(){
  const btn = document.getElementById("theme-toggle");
  
  // Only set up toggle if button is visible
  if (btn && btn.style.display !== "none") {
    // Update button text based on current theme
    function updateButtonText() {
      btn.textContent = document.body.classList.contains("dark") ? "☀️" : "🌙";
    }
    
    // Set initial button text
    updateButtonText();
    
    btn.addEventListener("click", () => {
      const dark = document.body.classList.toggle("dark");
      localStorage.setItem("theme_override", dark ? "dark" : "light");
      updateButtonText();
    });
  }
}

async function loadDarkModeFlag(){
  try {
    const res = await fetch("http://localhost:8787/check/dark-mode-launch");
    const data = await res.json();
    
    console.log("Dark mode worker response:", data);
    
    const override = localStorage.getItem("theme_override");
    
    if (data.enabled) {
      // Feature flag is enabled, show theme toggle and apply theme
      const btn = document.getElementById("theme-toggle");
      if (btn) {
        btn.style.display = "inline-block";
      }
      
      if (override) {
        document.body.classList.toggle("dark", override === "dark");
      } else {
        document.body.classList.toggle("dark", data.enabled);
      }
      
      // Update button text after theme is set
      if (btn) {
        btn.textContent = document.body.classList.contains("dark") ? "☀️" : "🌙";
      }
    } else {
      // Feature flag is disabled, hide theme toggle and force light mode
      const btn = document.getElementById("theme-toggle");
      if (btn) {
        btn.style.display = "none";
      }
      document.body.classList.remove("dark");
    }
  } catch (error) {
    console.error("Failed to load dark mode flag:", error);
    // Fall back to hiding theme toggle if worker is not available
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.style.display = "none";
    }
    document.body.classList.remove("dark");
  }
}
    

async function init() {
  const container = document.getElementById("signup-form");

  const signupVariant = await getVariant("signup-flow");

  await loadDarkModeFlag();
  setupThemeToggle();

  if (signupVariant === "variant") {
    container.innerHTML = renderVariant();
  } else {
    container.innerHTML = renderControl();
  }
}

init();