# Authentication & Customer Onboarding Setup

This guide explains how to set up and use the authentication and customer onboarding system in your Pathwise AI application.

## Overview

The system includes:
- Login and Signup pages
- Multi-step customer onboarding flow
- Role-based access control (RBAC)
- Permission management
- Supabase authentication backend

## Database Schema

The following tables have been created:

### `customers`
Stores customer profile information
- Links to Supabase auth.users
- Tracks onboarding progress
- Stores company details

### `roles`
Defines available user roles:
- Admin
- Manager
- User
- Viewer

### `permissions`
Defines granular permissions for different resources

### `role_permissions`
Links roles to their permissions

### `customer_roles`
Assigns roles to customers

### `onboarding_progress`
Tracks customer progress through onboarding steps

## Setup Instructions

### 1. Configure Supabase

Create a `.env` file in the project root with your Supabase credentials:

```bash
VITE_SUPABASE_URL=your-supabase-project-url
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 2. Database Migration

The database schema has been automatically created through the migration. It includes:
- All necessary tables
- Row Level Security (RLS) policies
- Default roles and permissions
- Trigger functions

### 3. Authentication Flow

#### Sign Up Flow
1. User visits `/auth/signup`
2. Fills in registration form (email, password, full name)
3. Account is created in Supabase Auth
4. Customer record is created in `customers` table
5. User is redirected to `/onboarding`

#### Login Flow
1. User visits `/auth/login`
2. Enters email and password
3. On success, redirected to main dashboard
4. Protected routes check authentication status

### 4. Onboarding Steps

The customer onboarding process consists of 5 steps:

#### Step 1: Personal Information
- Full name
- Phone number

#### Step 2: Company Details
- Company name
- Company size
- Industry

#### Step 3: Role Selection
- Choose from available roles (Admin, Manager, User, Viewer)
- Roles determine permissions

#### Step 4: Preferences
- Email notifications
- Weekly reports
- Product updates
- Tour notifications

#### Step 5: Completion
- Review summary
- Complete onboarding
- Redirect to dashboard

## Components

### Authentication Components

- `src/pages/auth/Login.tsx` - Login page
- `src/pages/auth/Signup.tsx` - Registration page
- `src/contexts/AuthContext.tsx` - Authentication context provider

### Onboarding Components

- `src/pages/onboarding/CustomerOnboarding.tsx` - Main onboarding container
- `src/components/onboarding/PersonalInfoStep.tsx` - Step 1
- `src/components/onboarding/CompanyInfoStep.tsx` - Step 2
- `src/components/onboarding/RoleSelectionStep.tsx` - Step 3
- `src/components/onboarding/PreferencesStep.tsx` - Step 4
- `src/components/onboarding/CompletionStep.tsx` - Step 5

## Usage

### Protected Routes

All main application routes are protected and require authentication:

```tsx
<ProtectedRoute>
  <Layout><Dashboard /></Layout>
</ProtectedRoute>
```

### Using Authentication Context

```tsx
import { useAuth } from "@/contexts/AuthContext";

function MyComponent() {
  const { user, signOut } = useAuth();

  return (
    <div>
      <p>Welcome, {user?.email}</p>
      <button onClick={signOut}>Sign Out</button>
    </div>
  );
}
```

### Checking Permissions

```tsx
// Query customer roles
const { data: customerRoles } = await supabase
  .from("customer_roles")
  .select(`
    role_id,
    roles (
      name,
      description
    )
  `)
  .eq("customer_id", user?.id);

// Query role permissions
const { data: permissions } = await supabase
  .from("role_permissions")
  .select(`
    permissions (
      name,
      resource,
      action
    )
  `)
  .eq("role_id", roleId);
```

## Security

### Row Level Security (RLS)

All tables have RLS enabled with policies that:
- Allow users to view and manage their own data
- Restrict access to other users' data
- Provide read-only access to roles and permissions

### Password Requirements

- Minimum 8 characters
- Enforced by Supabase Auth

## Customization

### Adding New Roles

```sql
INSERT INTO roles (name, description) VALUES
  ('Custom Role', 'Role description');
```

### Adding New Permissions

```sql
INSERT INTO permissions (name, description, resource, action) VALUES
  ('custom_permission', 'Permission description', 'resource_name', 'read');
```

### Assigning Permissions to Roles

```sql
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'Role Name' AND p.name = 'permission_name';
```

## Troubleshooting

### User not redirected after login
- Check browser console for errors
- Verify Supabase credentials in `.env`
- Ensure RLS policies are correctly configured

### Onboarding not saving progress
- Check network tab for API errors
- Verify user is authenticated
- Check RLS policies on `onboarding_progress` table

### Role not assigned
- Verify `customer_roles` table has correct data
- Check RLS policies on `customer_roles` table
- Ensure role exists in `roles` table

## API Routes

### Authentication
- `POST /auth/signup` - Create new account
- `POST /auth/login` - Sign in
- `POST /auth/signout` - Sign out

### Customer Data
- `GET /customers` - Get customer profile
- `PATCH /customers` - Update customer profile

### Roles & Permissions
- `GET /roles` - List all roles
- `GET /permissions` - List all permissions
- `GET /customer_roles` - Get user's roles

## Support

For issues or questions:
1. Check the Supabase dashboard for auth errors
2. Review RLS policies in the database
3. Check browser console for client-side errors
4. Review server logs for API errors
