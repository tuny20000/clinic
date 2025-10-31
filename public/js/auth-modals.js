// Auth Modals
const loginModal = document.getElementById('loginModal');
const registerModal = document.getElementById('registerModal');
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const closeBtns = document.querySelectorAll('.close');
const switchToRegister = document.getElementById('switchToRegister');
const switchToLogin = document.getElementById('switchToLogin');

// Open modals
if(loginBtn) {
  loginBtn.onclick = function() {
    loginModal.style.display = 'block';
    document.body.style.overflow = 'hidden';
  }
}

if(registerBtn) {
  registerBtn.onclick = function() {
    registerModal.style.display = 'block';
    document.body.style.overflow = 'hidden';
  }
}

// Close modals
closeBtns.forEach(btn => {
  btn.onclick = function() {
    loginModal.style.display = 'none';
    registerModal.style.display = 'none';
    document.body.style.overflow = 'auto';
  }
});

// Switch between login and register
if(switchToRegister) {
  switchToRegister.onclick = function() {
    loginModal.style.display = 'none';
    registerModal.style.display = 'block';
  }
}

if(switchToLogin) {
  switchToLogin.onclick = function() {
    registerModal.style.display = 'none';
    loginModal.style.display = 'block';
  }
}

// Close when clicking outside of modal
window.onclick = function(event) {
  if (event.target === loginModal) {
    loginModal.style.display = 'none';
    document.body.style.overflow = 'auto';
  }
  if (event.target === registerModal) {
    registerModal.style.display = 'none';
    document.body.style.overflow = 'auto';
  }
}

// Handle form submissions
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');

if(loginForm) {
  loginForm.onsubmit = function(e) {
    e.preventDefault();
    // Add your login logic here
    console.log('Login form submitted');
  }
}

if(registerForm) {
  registerForm.onsubmit = function(e) {
    e.preventDefault();
    // Add your registration logic here
    console.log('Register form submitted');
  }
}
