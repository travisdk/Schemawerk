namespace Shop.Infrastructure.Persistence;

public class ShopContext : DbContext
{
    public DbSet<Order> Orders { get; set; }
    public DbSet<Customer> Customers { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Order>(b =>
        {
            b.OwnsOne(o => o.Total);
            b.Property(o => o.CustomerId).HasConversion(c => c.Value, v => new CustomerId(v));
        });
    }
}
